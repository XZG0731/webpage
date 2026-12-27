import relaxImage from '@/assets/gallery/01-relax.webp'
import technologyImage from '@/assets/gallery/02-technology.webp'
import travelImage from '@/assets/gallery/03-guide.webp'
import historyImage from '@/assets/gallery/04-history.webp'
import imgImage from '@/assets/gallery/05-sports.webp'

export interface GalleryItem {
  id: string
  eyebrow: string
  title: string
  description: string
  image: string
  destination?: string
}

export const galleryItems: readonly GalleryItem[] = [
  {
    id: 'nature',
    eyebrow: 'Nature',
    title: 'Relax',
    description: 'Escape into peaceful forests and enjoy the calm beauty of nature.',
    image: relaxImage,
  },
  {
    id: 'technology',
    eyebrow: 'Innovation',
    title: 'Technology',
    description: 'Step into the age of autonomous robotics, precision mechanics, and future engineering.',
    image: technologyImage,
  },
  {
    id: 'journey',
    eyebrow: 'Journey',
    title: 'Travel',
    description: 'Create unforgettable memories in beautiful destinations.',
    image: travelImage,
    destination: '#/guide',
  },
  {
    id: 'history',
    eyebrow: 'Heritage',
    title: 'History',
    description: 'Walk through timeless monuments and stories shaped across the centuries.',
    image: historyImage,
    destination: '#/history',
  },
  {
    id: 'courage',
    eyebrow: 'Courage',
    title: 'Dare',
    description: 'Take risks, embrace opportunities and grow beyond limits.',
    image: imgImage,
  },
]
