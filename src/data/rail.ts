// The Rail's data. Three garment sheets (4 col x 2 row, 340 x 1024 cells) are
// never cut or re-hosted: every face is a CSS crop of them. Edit names, prices
// and order here.
import type { Product } from './products'

export type RailSheetName = 'side' | 'front' | 'back'

const SHEET_SOURCES: Record<RailSheetName, string> = {
  side: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261113_115504_3ab92758-5854-4a1c-85db-ff8efd929e86.png',
  front: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261113_115743_54dc8c72-0be0-4858-bd0c-10ecb399c16c.png',
  back: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261113_115613_7d45aea6-1bea-41ff-b878-72d7c8bcb9da.png',
}

export const RAIL_SHEETS = SHEET_SOURCES

/** WebP with alpha via the image proxy. */
export const railSheetUrl = (name: RailSheetName) =>
  `https://images.higgs.ai/?default=1&output=webp&url=${encodeURIComponent(SHEET_SOURCES[name])}&w=1360&q=85`

/** [y, h, hookX] in sheet px, indexed by garment k. */
export const RAIL_CROPS: Record<RailSheetName, [number, number, number][]> = {
  side: [
    [44, 619, 185],
    [45, 860, 514],
    [45, 876, 834],
    [45, 606, 1169],
    [1024, 937, 177],
    [1024, 936, 511],
    [1024, 907, 825],
    [1024, 962, 1166],
  ],
  front: [
    [79, 552, 175],
    [76, 900, 511],
    [76, 913, 848],
    [80, 550, 1179],
    [1024, 936, 177],
    [1024, 940, 513],
    [1024, 894, 851],
    [1024, 938, 1185],
  ],
  back: [
    [76, 515, 176],
    [60, 890, 508],
    [60, 901, 845],
    [76, 520, 1180],
    [1026, 931, 175],
    [1026, 929, 508],
    [1024, 901, 845],
    [1024, 934, 1184],
  ],
}

export interface RailItem {
  k: number
  name: string
  price: number
  slug: string
  blurb: string
}

export const RAIL_ITEMS: RailItem[] = [
  { k: 0, name: 'Noir Tailored Blazer', price: 289, slug: 'noir-tailored-blazer', blurb: 'Sharp-shouldered wool, single button' },
  { k: 1, name: 'Ivory Belted Trench', price: 340, slug: 'ivory-belted-trench', blurb: 'Long cotton twill, storm flap' },
  { k: 2, name: 'Oxblood Silk Slip', price: 185, slug: 'oxblood-silk-slip', blurb: 'Bias-cut, thin straps' },
  { k: 3, name: 'Taupe Wool Blazer', price: 265, slug: 'taupe-wool-blazer', blurb: 'Soft shoulder, half lined' },
  { k: 4, name: 'Champagne Bias Slip', price: 175, slug: 'champagne-bias-slip', blurb: 'Fluid satin, cowl back' },
  { k: 5, name: 'Pearl Silk Slip', price: 195, slug: 'pearl-silk-slip', blurb: 'Pearl silk, lace-trim hem' },
  { k: 6, name: 'Taupe Belted Trench', price: 320, slug: 'taupe-belted-trench', blurb: 'Wide lapels, self belt' },
  { k: 7, name: 'Oxblood Satin Gown', price: 395, slug: 'oxblood-satin-gown', blurb: 'Floor-length satin, low back' },
]

/** Twenty pieces, k order. */
export const RAIL_ORDER = [0, 1, 2, 3, 4, 0, 5, 6, 7, 0, 4, 1, 2, 3, 5, 6, 7, 1, 4, 3]

export const RAIL_SIZES = ['S', 'M', 'L', 'XL']

// The rail garments are also real catalogue entries so the existing cart and
// product pages can hold them. They stay out of the shop grid (see Shop.tsx),
// and the rail's own quick-view links to their product page.
export const railProducts: Product[] = RAIL_ITEMS.map((item) => ({
  slug: item.slug,
  name: item.name,
  price: item.price,
  category: 'tailoring',
  image: `/images/rail-${item.k}.jpg`,
  short: item.blurb,
  description: `${item.name} from the rail. ${item.blurb}, cut in small numbers and finished by hand in the studio.`,
  details: ['Cut in small runs', 'Hand-finished in the studio', 'Free shipping over $150'],
  materials: 'Outer: wool and silk blends. Dry clean only.',
  options: { name: 'Size', values: RAIL_SIZES },
}))
