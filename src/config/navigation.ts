import type { Component } from 'vue'
import {
  BookOpenText,
  Bot,
  Boxes,
  Code2,
  Compass,
  Gamepad2,
  Gauge,
  Grid3X3,
  Palette,
  Sparkles,
  Zap,
} from 'lucide-vue-next'
import {
  siBehance,
  siBilibili,
  siDouban,
  siDribbble,
  siFigma,
  siGithub,
  siMdnwebdocs,
  siQq,
  siStackoverflow,
  siSteam,
  siTaobao,
  siUnsplash,
  siVuedotjs,
  siYoutube,
  siZhihu,
} from 'simple-icons'
import type { SimpleIcon } from 'simple-icons'
import type { EffectTheme } from '@/components/ThemeEffectCanvas.vue'

export interface NavLink {
  name: string
  url: string
  /** 留空时会自动显示 Lucide 的地球图标。 */
  icon?: SimpleIcon
  /** 站内服务等非品牌链接使用 Lucide 图标。 */
  lucideIcon?: Component
  /** 可选说明，替代网址作为第二行文字。 */
  hint?: string
}

export interface NavCategoryTab {
  id: string
  label: string
  links: NavLink[]
  /** 可选动态数据源（如 'life-deals' 实时薅羊毛活动列表）。 */
  dynamicFeed?: 'life-deals'
}

export interface NavCategory {
  id: string
  title: string
  englishTitle: string
  description: string
  icon: Component
  effectTheme: EffectTheme
  backdropGradient: string
  links: NavLink[]
  /** 可选子标签分组；配置后在展开面板顶部显示切换标签。 */
  tabs?: NavCategoryTab[]
}

export interface SearchProvider {
  id: 'google' | 'bing'
  name: string
  searchUrl: string
}

/** 搜索服务。调整顺序会同步改变顶部切换按钮的顺序。 */
export const searchProviders: readonly SearchProvider[] = [
  { id: 'bing', name: 'Bing', searchUrl: 'https://www.bing.com/search?q=' },
  { id: 'google', name: 'Google', searchUrl: 'https://www.google.com/search?q=' },
]

export const defaultSearchProviderId: SearchProvider['id'] = 'bing'

/**
 * 个人导航数据。
 *
 * 增删链接时只需编辑下面对应分类的 links 数组：
 *   { name: '显示名称', url: '完整网址', icon: siGithub }
 * 站内链接可用 lucideIcon 指定 Lucide 图标，并用 hint 补充说明。
 * icon / lucideIcon 可省略；分类、图标和背景图也从这里统一调整。
 */
export const navCategories: readonly NavCategory[] = [
  {
    id: 'common',
    title: '常用',
    englishTitle: 'Everyday',
    description: '每天都会打开的几个地方。',
    icon: Sparkles,
    effectTheme: 'common',
    backdropGradient:
      'radial-gradient(circle at 72% 28%, rgba(251, 146, 60, 0.28), transparent 55%), linear-gradient(155deg, #16111c 0%, #2b1d2e 55%, #181118 100%)',
    links: [
      { name: '知乎', url: 'https://www.zhihu.com/', icon: siZhihu },
      { name: '豆瓣', url: 'https://www.douban.com/', icon: siDouban },
      { name: '淘宝', url: 'https://www.taobao.com/', icon: siTaobao },
    ],
    tabs: [
      {
        id: 'sites',
        label: '常用网站',
        links: [
          { name: '知乎', url: 'https://www.zhihu.com/', icon: siZhihu },
          { name: '豆瓣', url: 'https://www.douban.com/', icon: siDouban },
          { name: '淘宝', url: 'https://www.taobao.com/', icon: siTaobao },
        ],
      },
      {
        id: 'life-service',
        label: '生活服务',
        dynamicFeed: 'life-deals',
        links: [],
      },
    ],
  },
  {
    id: 'development',
    title: '开发',
    englishTitle: 'Development',
    description: '写代码、查文档的日常工具。',
    icon: Code2,
    effectTheme: 'development',
    backdropGradient:
      'radial-gradient(circle at 50% 45%, rgba(20, 184, 166, 0.26), transparent 55%), linear-gradient(155deg, #031214 0%, #072229 55%, #041017 100%)',
    links: [
      { name: 'GitHub', url: 'https://github.com/', icon: siGithub },
      { name: 'MDN Web Docs', url: 'https://developer.mozilla.org/zh-CN/', icon: siMdnwebdocs },
      { name: 'Stack Overflow', url: 'https://stackoverflow.com/', icon: siStackoverflow },
      { name: 'Vue.js', url: 'https://cn.vuejs.org/', icon: siVuedotjs },
    ],
  },
  {
    id: 'design',
    title: '设计',
    englishTitle: 'Design',
    description: '收集灵感与免费素材。',
    icon: Palette,
    effectTheme: 'design',
    backdropGradient:
      'radial-gradient(circle at 60% 45%, rgba(168, 85, 247, 0.3), transparent 55%), linear-gradient(155deg, #110a24 0%, #1e113a 55%, #0f091f 100%)',
    links: [
      { name: 'Figma', url: 'https://www.figma.com/', icon: siFigma },
      { name: 'Dribbble', url: 'https://dribbble.com/', icon: siDribbble },
      { name: 'Behance', url: 'https://www.behance.net/', icon: siBehance },
      { name: 'Unsplash', url: 'https://unsplash.com/', icon: siUnsplash },
    ],
  },
  {
    id: 'entertainment',
    title: '娱乐',
    englishTitle: 'Entertainment',
    description: '忙里偷闲，放松一下。',
    icon: Gamepad2,
    effectTheme: 'entertainment',
    backdropGradient:
      'radial-gradient(circle at 50% 40%, rgba(217, 70, 239, 0.28), transparent 55%), linear-gradient(155deg, #0d061c 0%, #1d0b36 55%, #120721 100%)',
    links: [
      { name: '哔哩哔哩', url: 'https://www.bilibili.com/', icon: siBilibili },
      { name: 'YouTube', url: 'https://www.youtube.com/', icon: siYoutube },
      { name: 'QQ音乐', url: 'https://y.qq.com/', icon: siQq },
      { name: 'Steam', url: 'https://store.steampowered.com/', icon: siSteam },
    ],
    tabs: [
      {
        id: 'media',
        label: '影音',
        links: [
          { name: '哔哩哔哩', url: 'https://www.bilibili.com/', icon: siBilibili },
          { name: 'YouTube', url: 'https://www.youtube.com/', icon: siYoutube },
          { name: 'QQ音乐', url: 'https://y.qq.com/', icon: siQq },
          { name: 'Steam', url: 'https://store.steampowered.com/', icon: siSteam },
        ],
      },
      {
        id: 'games',
        label: '游戏',
        links: [
          {
            name: '星穹抽卡',
            url: '#/gacha',
            lucideIcon: Sparkles,
            hint: '单抽 / 十连 · 5星保底 · 图鉴收集',
          },
          {
            name: '数独游戏',
            url: '#/sudoku',
            lucideIcon: Grid3X3,
            hint: '九宫格推理 · 四档难度 · 笔记 / 提示',
          },
          {
            name: '霓虹弹球',
            url: '#/breaker',
            lucideIcon: Zap,
            hint: '粒子拖尾 · 多球分裂 · 激光道具 · 赛博打砖块',
          },
        ],
      },
    ],
  },
  {
    id: 'services',
    title: '本站服务',
    englishTitle: 'Site Services',
    description: '这个站点能为你做什么。',
    icon: Boxes,
    effectTheme: 'services',
    backdropGradient:
      'radial-gradient(circle at 50% 50%, rgba(59, 130, 246, 0.26), transparent 55%), linear-gradient(155deg, #05101b 0%, #0b1e33 55%, #061220 100%)',
    links: [
      {
        name: 'AI 助手',
        url: '#/agent',
        lucideIcon: Bot,
        hint: 'Antigravity · Hermes · DSH 多引擎流式对话（只读安全模式）',
      },
      {
        name: '服务监控',
        url: '#/services',
        lucideIcon: Compass,
        hint: 'Caddy · 青龙面板 · Redis · MySQL 等服务配置与状态',
      },
      { name: '状态监控', url: '#/monitor', lucideIcon: Gauge, hint: 'Linux 服务器 · 实时性能指标' },
      {
        name: '使用说明',
        url: 'https://github.com/XZG0731/webpage#readme',
        lucideIcon: BookOpenText,
        hint: '本地运行与部署文档',
      },
      {
        name: '项目源码',
        url: 'https://github.com/XZG0731/webpage',
        icon: siGithub,
        hint: 'GitHub 仓库',
      },
    ],
  },
]
