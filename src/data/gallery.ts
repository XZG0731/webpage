import type { EffectTheme } from '@/components/ThemeEffectCanvas.vue'

export interface GalleryItem {
  id: string
  eyebrow: string
  title: string
  description: string
  effectTheme: EffectTheme
  backdropGradient: string
  destination?: string
}

export const galleryItems: readonly GalleryItem[] = [
  {
    id: 'nature',
    eyebrow: 'Nature',
    title: 'Astra',
    description: 'Escape into peaceful forests and enjoy the calm beauty of nature.',
    effectTheme: 'nature',
    backdropGradient:
      'radial-gradient(circle at 50% 48%, rgba(89, 219, 238, 0.22), rgba(252, 115, 191, 0.14) 38%, transparent 65%), linear-gradient(160deg, #030308 0%, #0b0818 52%, #04040a 100%)',
    destination: '#/solar',
  },
  {
    id: 'technology',
    eyebrow: 'Innovation',
    title: 'Technology',
    description: 'Step into the age of autonomous robotics, precision mechanics, and future engineering.',
    effectTheme: 'technology',
    backdropGradient:
      'radial-gradient(circle at 50% 40%, rgba(56, 189, 248, 0.3), transparent 55%), linear-gradient(160deg, #020817 0%, #081a3d 52%, #030a18 100%)',
    destination: '#/tech',
  },
  {
    id: 'journey',
    eyebrow: 'Journey',
    title: 'Guide',
    description: 'Create unforgettable memories in beautiful destinations.',
    effectTheme: 'journey',
    backdropGradient:
      'radial-gradient(circle at 50% 80%, rgba(251, 191, 114, 0.26), transparent 55%), linear-gradient(160deg, #07091a 0%, #151c42 52%, #241b38 100%)',
    destination: '#/guide',
  },
  {
    id: 'history',
    eyebrow: 'Heritage',
    title: 'History',
    description: 'Walk through timeless monuments and stories shaped across the centuries.',
    effectTheme: 'history',
    backdropGradient:
      'radial-gradient(circle at 50% 42%, rgba(245, 166, 56, 0.28), transparent 55%), linear-gradient(160deg, #0f0805 0%, #26160a 52%, #120a05 100%)',
    destination: '#/history',
  },
  {
    id: 'courage',
    eyebrow: 'Global',
    title: 'News',
    description: 'Follow breaking international headlines, global affairs, and visual world stories in real time.',
    effectTheme: 'courage',
    backdropGradient:
      'radial-gradient(circle at 50% 50%, rgba(255, 86, 54, 0.3), transparent 55%), linear-gradient(160deg, #140408 0%, #330b14 52%, #180508 100%)',
    destination: '#/news',
  },
]
