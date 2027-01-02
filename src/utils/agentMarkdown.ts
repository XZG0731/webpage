export interface ExtractedSource {
  url: string
  domain: string
  label: string
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function isSafeHttpUrl(url: string): boolean {
  return /^https?:\/\/[^\s<>"']+$/i.test(url)
}

export function formatShortUrlLabel(rawUrl: string): { domain: string; shortLabel: string } {
  try {
    const parsed = new URL(rawUrl)
    const domain = parsed.hostname.replace(/^www\./i, '')
    const segments = parsed.pathname.split('/').filter(Boolean)
    if (segments.length === 0) {
      return { domain, shortLabel: domain }
    }
    const first = segments[0] ?? ''
    if (domain === 'github.com' && segments.length >= 2) {
      return { domain, shortLabel: `github.com/${segments[0]}/${segments[1]}` }
    }
    if (first.length <= 18 && !/^[0-9a-f-]{12,}$/i.test(first)) {
      return { domain, shortLabel: `${domain}/${first}` }
    }
    return { domain, shortLabel: domain }
  } catch {
    return { domain: 'link', shortLabel: rawUrl.slice(0, 28) }
  }
}

function cleanTrailingUrlPunct(rawUrl: string): { url: string; trailing: string } {
  let url = rawUrl
  let trailing = ''
  while (url.length > 0) {
    const last = url[url.length - 1]!
    if (/[.,;:!?'"，。；：！？、》】」』\]]/.test(last)) {
      trailing = last + trailing
      url = url.slice(0, -1)
    } else if (last === ')' && (url.match(/\(/g)?.length ?? 0) < (url.match(/\)/g)?.length ?? 0)) {
      trailing = last + trailing
      url = url.slice(0, -1)
    } else {
      break
    }
  }
  return { url, trailing }
}

export function extractSources(raw: string): ExtractedSource[] {
  if (!raw) return []
  // Strip fenced code blocks before scanning for citation URLs
  const withoutCode = raw.replace(/```[\s\S]*?```/g, '')
  const seen = new Map<string, ExtractedSource>()

  // 1. Markdown links [label](https://...)
  const mdLinkRe = /\[([^\]\n]{1,100})\]\((https?:\/\/[^\s)]+)\)/g
  for (const m of withoutCode.matchAll(mdLinkRe)) {
    const rawLabel = (m[1] ?? '').trim()
    const { url } = cleanTrailingUrlPunct((m[2] ?? '').trim())
    if (!isSafeHttpUrl(url) || seen.has(url)) continue
    const { domain, shortLabel } = formatShortUrlLabel(url)
    const label = /^https?:\/\//i.test(rawLabel) || rawLabel.length > 36 ? shortLabel : rawLabel
    seen.set(url, { url, domain, label })
  }

  // 2. Bare URLs
  const bareUrlRe = /https?:\/\/[^\s<>"'`)\]]+/g
  for (const m of withoutCode.matchAll(bareUrlRe)) {
    const { url } = cleanTrailingUrlPunct(m[0])
    if (!isSafeHttpUrl(url) || seen.has(url)) continue
    const { domain, shortLabel } = formatShortUrlLabel(url)
    seen.set(url, { url, domain, label: shortLabel })
  }

  return Array.from(seen.values()).slice(0, 12)
}

function renderInline(rawText: string): string {
  const tokens: string[] = []
  const stash = (html: string) => {
    const idx = tokens.length
    tokens.push(html)
    return `\u0001TOK_${idx}\u0001`
  }

  // 1. Inline code first so URLs inside code are untouched
  let text = rawText.replace(/`([^`\n]+)`/g, (_, code: string) =>
    stash(`<code class="md-inline-code">${escapeHtml(code)}</code>`),
  )

  // 2. Markdown links [label](https://...)
  text = text.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (full, rawLabel: string, rawUrl: string) => {
    const { url, trailing } = cleanTrailingUrlPunct(rawUrl.trim())
    if (!isSafeHttpUrl(url)) return full
    const { shortLabel } = formatShortUrlLabel(url)
    const trimmedLabel = rawLabel.trim()
    const display =
      /^https?:\/\//i.test(trimmedLabel) || trimmedLabel.length > 48 ? shortLabel : trimmedLabel
    return (
      stash(
        `<a class="md-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(url)}">${escapeHtml(display)}<span class="md-ext">↗</span></a>`,
      ) + escapeHtml(trailing)
    )
  })

  // 3. Bare URLs -> compact domain pills (prevent cluttering prose with long URLs)
  text = text.replace(/https?:\/\/[^\s<>"'`\u0001]+/g, (match) => {
    const { url, trailing } = cleanTrailingUrlPunct(match)
    if (!isSafeHttpUrl(url)) return match
    const { shortLabel } = formatShortUrlLabel(url)
    return (
      stash(
        `<a class="md-url-pill" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(url)}">${escapeHtml(shortLabel)}<span class="md-ext">↗</span></a>`,
      ) + escapeHtml(trailing)
    )
  })

  // 4. Escape remaining plain text and format emphasis
  text = escapeHtml(text)
  text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
  text = text.replace(/~~([^~\n]+)~~/g, '<del>$1</del>')
  text = text.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>')

  // 5. Restore stashed HTML tokens
  tokens.forEach((html, idx) => {
    text = text.replace(`\u0001TOK_${idx}\u0001`, html)
  })

  return text
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '')
  if (!trimmed.includes('-')) return false
  return trimmed.split('|').every((cell) => /^\s*:?-{2,}:?\s*$/.test(cell))
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim())
}

export function renderRichMarkdown(raw: string): string {
  if (!raw) return ''

  const codeBlocks: string[] = []
  const withCodePlaceholders = raw.replace(
    /```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g,
    (_, lang: string, code: string) => {
      const idx = codeBlocks.length
      const cleanCode = code.replace(/\n$/, '')
      const encoded = encodeURIComponent(cleanCode)
      const langLabel = lang ? escapeHtml(lang) : 'code'
      codeBlocks.push(
        `<div class="md-code-wrap"><div class="md-code-head"><span class="md-code-lang">${langLabel}</span><button type="button" class="md-copy-code" data-copy-code="${encoded}">复制代码</button></div><pre class="md-pre"><code>${escapeHtml(cleanCode)}</code></pre></div>`,
      )
      return `\n\u0000CODEBLOCK_${idx}\u0000\n`
    },
  )

  const lines = withCodePlaceholders.split(/\r?\n/)
  const out: string[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i] ?? ''
    const trimmed = line.trim()

    if (!trimmed) {
      i += 1
      continue
    }

    const codeMatch = trimmed.match(/^\u0000CODEBLOCK_(\d+)\u0000$/)
    if (codeMatch) {
      out.push(codeBlocks[Number(codeMatch[1])] ?? '')
      i += 1
      continue
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push('<hr class="md-hr" />')
      i += 1
      continue
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/)
    if (headingMatch) {
      const level = headingMatch[1]!.length
      const tag = level <= 2 ? 'h3' : 'h4'
      const cls = level <= 2 ? 'md-h3' : 'md-h4'
      out.push(`<${tag} class="${cls}">${renderInline(headingMatch[2]!)}</${tag}>`)
      i += 1
      continue
    }

    // GFM Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1] ?? '')) {
      const headers = splitTableRow(trimmed)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && (lines[i] ?? '').trim().includes('|')) {
        rows.push(splitTableRow(lines[i]!))
        i += 1
      }
      const thead = `<thead><tr>${headers.map((h) => `<th>${renderInline(h)}</th>`).join('')}</tr></thead>`
      const tbody = `<tbody>${rows
        .map((r) => `<tr>${headers.map((_, colIdx) => `<td>${renderInline(r[colIdx] ?? '')}</td>`).join('')}</tr>`)
        .join('')}</tbody>`
      out.push(`<div class="md-table-wrap"><table class="md-table">${thead}${tbody}</table></div>`)
      continue
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = []
      while (i < lines.length && (lines[i] ?? '').trim().startsWith('>')) {
        quoteLines.push((lines[i] ?? '').trim().replace(/^>\s?/, ''))
        i += 1
      }
      out.push(
        `<blockquote class="md-quote">${quoteLines.map((q) => renderInline(q)).join('<br />')}</blockquote>`,
      )
      continue
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i] ?? '')) {
        items.push((lines[i] ?? '').replace(/^\s*[-*+]\s+/, ''))
        i += 1
      }
      out.push(`<ul class="md-ul">${items.map((it) => `<li>${renderInline(it)}</li>`).join('')}</ul>`)
      continue
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i] ?? '')) {
        items.push((lines[i] ?? '').replace(/^\s*\d+\.\s+/, ''))
        i += 1
      }
      out.push(`<ol class="md-ol">${items.map((it) => `<li>${renderInline(it)}</li>`).join('')}</ol>`)
      continue
    }

    // Regular paragraph (merge consecutive plain lines)
    const paraLines: string[] = []
    while (i < lines.length) {
      const cur = (lines[i] ?? '').trim()
      if (
        !cur ||
        /^\u0000CODEBLOCK_\d+\u0000$/.test(cur) ||
        /^#{1,4}\s+/.test(cur) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(cur) ||
        cur.startsWith('>') ||
        /^[-*+]\s+/.test(cur) ||
        /^\d+\.\s+/.test(cur) ||
        (cur.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1] ?? ''))
      ) {
        break
      }
      paraLines.push(lines[i]!)
      i += 1
    }
    out.push(`<p class="md-p">${paraLines.map((p) => renderInline(p)).join('<br />')}</p>`)
  }

  return out.join('')
}
