// The catalogue. Images live in public/images; swap them and this file to
// make the store yours. Prices are in whole currency units.
import { railProducts } from './rail'

export type Category = 'hoodies' | 'tees' | 'outerwear' | 'bottoms' | 'accessories' | 'tailoring'

export const categories: { key: Category; label: string; image: string; blurb: string }[] = [
  { key: 'hoodies', label: 'Hoodies', image: '/images/hoodie.jpg', blurb: 'Heavyweight, cut loose' },
  { key: 'outerwear', label: 'Outerwear', image: '/images/puffer.jpg', blurb: 'Built for bad weather' },
  { key: 'bottoms', label: 'Bottoms', image: '/images/cargo.jpg', blurb: 'Cargos, wide and low' },
]

export interface Product {
  slug: string
  name: string
  price: number
  compareAt?: number
  category: Category
  image: string
  badge?: 'New' | 'Bestseller' | 'Low stock'
  short: string
  description: string
  details: string[]
  materials: string
  options?: { name: string; values: string[] }
  featured?: boolean
}

const sizes = { name: 'Size', values: ['S', 'M', 'L', 'XL'] }

export const products: Product[] = [
  {
    slug: 'ashes-hoodie',
    name: 'Ashes hoodie',
    price: 98,
    category: 'hoodies',
    image: '/images/hoodie.jpg',
    badge: 'Bestseller',
    short: 'Heavyweight fleece, washed black',
    description:
      'Our heaviest hoodie, cut wide through the body with a dropped shoulder and a hood that actually stands up. Garment-dyed to a faded black that reads broken-in from day one.',
    details: ['480 gsm brushed-back fleece', 'Dropped shoulder, boxy body', 'Double-lined hood and flat drawcords'],
    materials: '100% carded cotton fleece, garment-dyed and pre-shrunk. Wash cold, hang dry.',
    options: sizes,
    featured: true,
  },
  {
    slug: 'static-boxy-tee',
    name: 'Static boxy tee',
    price: 42,
    category: 'tees',
    image: '/images/tee.jpg',
    badge: 'New',
    short: '240 gsm cotton, off-white',
    description:
      'A short, boxy tee with a thick ribbed collar that keeps its shape past the fortieth wash. Cut a touch cropped so it sits right over a wide trouser.',
    details: ['240 gsm combed cotton jersey', 'Boxy body, slightly cropped', 'Reinforced ribbed collar'],
    materials: '100% combed cotton, tubular knit. Machine wash cold, tumble low.',
    options: sizes,
    featured: true,
  },
  {
    slug: 'inferno-puffer',
    name: 'Inferno puffer',
    price: 240,
    category: 'outerwear',
    image: '/images/puffer.jpg',
    short: 'Glossy shell, oversized volume',
    description:
      'A proper winter jacket with nowhere to go but the street. High collar, oversized baffles and a matte hardware set that stays quiet against the glossy shell.',
    details: ['Recycled ripstop shell with matte coating', 'High collar and storm cuffs', 'Two zip hand pockets, one inner pocket'],
    materials: 'Recycled polyester ripstop, 100% recycled fill. Wipe clean or cold wash.',
    options: sizes,
    featured: true,
  },
  {
    slug: 'void-cargo-pant',
    name: 'Void cargo pant',
    price: 128,
    category: 'bottoms',
    image: '/images/cargo.jpg',
    badge: 'Bestseller',
    short: 'Wide leg, washed black',
    description:
      'A wide, straight cargo with big bellowed pockets that sit flat when empty. Cut long enough to stack on a boot, with a drawcord hem to take them in.',
    details: ['Wide straight leg with drawcord hem', 'Two bellowed cargo pockets', 'Reinforced seat and knees'],
    materials: '100% cotton canvas, 12 oz, garment-washed. Machine wash cold.',
    options: sizes,
    featured: true,
  },
  {
    slug: 'hellfire-tee',
    name: 'Hellfire tee',
    price: 46,
    category: 'tees',
    image: '/images/flame-tee.jpg',
    badge: 'Low stock',
    short: 'Hand-pulled print, faded red',
    description:
      'An oversized tee printed one at a time with a distressed flame pull. The wash is uneven on purpose, so every shirt fades its own way.',
    details: ['Oversized fit, dropped shoulder', 'Hand-pulled water-based print', 'Garment-washed for a worn hand'],
    materials: '100% cotton jersey, 220 gsm. Water-based ink. Wash inside out, cold.',
    options: sizes,
  },
  {
    slug: 'pitch-track-jacket',
    name: 'Pitch track jacket',
    price: 152,
    category: 'outerwear',
    image: '/images/track-jacket.jpg',
    badge: 'New',
    short: 'Nylon shell, contrast piping',
    description:
      'A zip-through track jacket in dry nylon with thin contrast piping down the sleeve. Light enough to live in a bag, loud enough to wear on its own.',
    details: ['Dry nylon shell with mesh lining', 'Full-length zip and stand collar', 'Contrast piping, elastic cuffs'],
    materials: '100% nylon shell, polyester mesh lining. Machine wash cold, hang dry.',
    options: sizes,
    featured: true,
  },
  {
    slug: 'grit-cargo-short',
    name: 'Grit cargo short',
    price: 82,
    category: 'bottoms',
    image: '/images/shorts.jpg',
    short: 'Sand canvas, knee length',
    description:
      'The Void cargo, shortened for summer. Same canvas, same pockets, sitting just above the knee with a wide opening that does not grab.',
    details: ['Wide leg, above-the-knee', 'Two bellowed cargo pockets', 'Belt loops and a drawcord waist'],
    materials: '100% cotton canvas, 10 oz, garment-washed. Machine wash cold.',
    options: sizes,
  },
  {
    slug: 'ember-beanie',
    name: 'Ember beanie',
    price: 36,
    category: 'accessories',
    image: '/images/beanie.jpg',
    short: 'Chunky rib knit, burnt orange',
    description:
      'A short, chunky beanie that sits above the ears without squeezing. Knitted from a soft lambswool blend in a burnt orange we dye in small lots.',
    details: ['One size, short cuff', 'Chunky 2x2 rib', 'Knitted in Portugal'],
    materials: '80% lambswool, 20% recycled nylon. Hand wash cool, dry flat.',
  },
  {
    slug: 'dead-drop-sling',
    name: 'Dead drop sling',
    price: 64,
    category: 'accessories',
    image: '/images/sling.jpg',
    short: 'Technical nylon, matte hardware',
    description:
      'A crossbody sling for phone, keys, cards and not much else. Webbing strap adjusts with one hand, and the whole thing packs into its own pocket.',
    details: ['Adjustable webbing strap', 'Magnetic quick-release buckle', 'Packs into its own front pocket'],
    materials: '420D recycled nylon, YKK hardware. Wipe clean.',
  },
  {
    slug: 'bone-crewneck',
    name: 'Bone crewneck',
    price: 92,
    category: 'hoodies',
    image: '/images/crewneck.jpg',
    short: 'Heavyweight fleece, bone',
    description:
      'The Ashes hoodie without the hood: same 480 gsm fleece, boxy body and ribbed cuffs, in an undyed bone that goes with everything you already own.',
    details: ['480 gsm brushed-back fleece', 'Boxy body, ribbed cuffs', 'Undyed, so it ages honestly'],
    materials: '100% carded cotton fleece, undyed. Wash cold, hang dry.',
    options: sizes,
    featured: true,
  },
]

export const bySlug = (slug: string) => products.find((p) => p.slug === slug) ?? railProducts.find((p) => p.slug === slug)
export const featured = products.filter((p) => p.featured)
export const newArrivals = products.slice(0, 4)

export const FREE_SHIPPING_AT = 150
