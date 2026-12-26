import relaxImage from '@/assets/gallery/01-relax.webp'
import exploreImage from '@/assets/gallery/02-explore.webp'
import travelImage from '@/assets/gallery/03-guide.webp'
import achieveImage from '@/assets/gallery/04-achieve.webp'
import imgImage from '@/assets/gallery/05-sports.webp'
import relaxMusic from '@/assets/music/01-geography.mp3'
import exploreMusic from '@/assets/music/02-explore.mp3'
import travelMusic from '@/assets/music/03-travel.mp3'
import achieveMusic from '@/assets/music/04-achieve.mp3'
import dareMusic from '@/assets/music/05-sports.mp3'

export interface GalleryItem {
  id: string
  eyebrow: string
  title: string
  description: string
  image: string
  music: string
  destination?: string
}

export const galleryItems: readonly GalleryItem[] = [
  {
    id: 'nature',
    eyebrow: 'Nature',
    title: 'Relax',
    description: 'Escape into peaceful forests and enjoy the calm beauty of nature.',
    image: relaxImage,
    music: relaxMusic,
  },
  {
    id: 'adventure',
    eyebrow: 'Adventure',
    title: 'Explore',
    description: 'Discover new places, cultures and experiences around the world.',
    image: exploreImage,
    music: exploreMusic,
  },
  {
    id: 'journey',
    eyebrow: 'Journey',
    title: 'Travel',
    description: 'Create unforgettable memories in beautiful destinations.',
    image: travelImage,
    music: travelMusic,
    destination: '#/guide',
  },
  {
    id: 'success',
    eyebrow: 'Success',
    title: 'Achieve',
    description: 'Turn your goals into reality through dedication and focus.',
    image: achieveImage,
    music: achieveMusic,
  },
  {
    id: 'courage',
    eyebrow: 'Courage',
    title: 'Dare',
    description: 'Take risks, embrace opportunities and grow beyond limits.',
    image: imgImage,
    music: dareMusic,
  },
]
