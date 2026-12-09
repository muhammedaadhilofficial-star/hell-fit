import { products as baseProducts, type Product } from '../../data/products'
import { RAIL_ITEMS as baseRailItems, railProducts as baseRailProducts, type RailItem } from '../../data/rail'

/**
 * Everything the developer panel can edit. This module is React-free on
 * purpose: the browser store and the Worker (which persists and sanitizes the
 * same document) both import it, so a saved site is validated the same way.
 */
export interface SiteContent {
  brand: { name: string; announcement: string; footerNote: string }
  shipping: { freeAt: number }
  theme: { accent: string; bg: string; fg: string }
  home: {
    eyebrow: string
    titleTop: string
    titleBottom: string
    intro: string
    primaryCta: string
    secondaryCta: string
    editorialEyebrow: string
    editorialTitle: string
    editorialBody: string
  }
  footer: { headline: string; note: string }
  about: { eyebrow: string; title: string; lead: string; body: string }
  products: Product[]
  railItems: RailItem[]
}

export const defaultContent: SiteContent = {
  brand: {
    name: 'Hell Fit',
    announcement: 'Free shipping over $150 — drop 004 is live',
    footerNote: 'Made in small runs, worn hard.',
  },
  shipping: { freeAt: 150 },
  theme: { accent: '#ff4a1c', bg: '#0c0b0a', fg: '#f4efe6' },
  home: {
    eyebrow: 'Drop 004 — live now',
    titleTop: 'Built for',
    titleBottom: 'the heat',
    intro: 'Heavyweight streetwear cut loose and made to take a beating. Small runs, no restocks, every piece shipped from our studio in Lisbon.',
    primaryCta: 'Shop the drop',
    secondaryCta: 'Our story',
    editorialEyebrow: 'The studio',
    editorialTitle: 'Cut loose in a two-room studio in Lisbon',
    editorialBody:
      'Hell Fit started with two people, one screen printer and a run of forty hoodies that sold in a weekend. We still cut every drop in small numbers, we still print by hand, and we still keep what we make.',
  },
  footer: {
    headline: 'Join the list. Get the drop before it sells out',
    note: 'One email per drop, nothing else. This demo form does not save addresses or send email.',
  },
  about: {
    eyebrow: 'The studio',
    title: 'Two people, one printer, no restocks',
    lead: 'We started in 2021 with forty hoodies and a borrowed screen',
    body: 'Hell Fit is a two-person label working out of a studio in Lisbon. We design the pieces, cut the samples, print the graphics and pack the orders ourselves. When a drop sells out, that is it — we would rather make something new than run the same thing twice.\n\nEverything is made within an hour of the studio by people we have worked with for years. Heavy fleece, dry nylon, 12 oz canvas. Nothing precious, nothing that needs special care, and nothing that falls apart after a season.\n\nOrders ship within two days in recycled mailers. If a fit is wrong, send it back within thirty days and we will swap it or refund you.',
  },
  products: baseProducts,
  railItems: baseRailItems,
}

export const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T

/** Rail garments as catalogue products, with the developer's names and prices. */
export const railCatalogue = (items: RailItem[]) =>
  baseRailProducts.map((product, index) => ({
    ...product,
    name: items[index]?.name ?? product.name,
    price: items[index]?.price ?? product.price,
  }))

/** Used by the cart and product pages so edits resolve everywhere. */
export const resolveProductIn = (content: SiteContent, slug: string): Product | undefined =>
  content.products.find((product) => product.slug === slug) ?? railCatalogue(content.railItems).find((product) => product.slug === slug)

export function allRailProductsIn(content: SiteContent): Product[] {
  return railCatalogue(content.railItems)
}

const clampText = (value: unknown, fallback: string, max = 2000) =>
  typeof value === 'string' ? value.slice(0, max) : fallback

const clampNumber = (value: unknown, fallback: number, min: number, max: number) => {
  const number = typeof value === 'string' ? Number(value) : value
  return typeof number === 'number' && Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback
}

const clampColor = (value: unknown, fallback: string) =>
  typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback

/** Tolerant validation for imports, saved content and AI output; never trusts shape. */
export function sanitizeContent(raw: unknown): SiteContent | null {
  if (!raw || typeof raw !== 'object') return null
  const input = raw as Record<string, unknown>
  const brand = (input.brand ?? {}) as Record<string, unknown>
  const shipping = (input.shipping ?? {}) as Record<string, unknown>
  const theme = (input.theme ?? {}) as Record<string, unknown>
  const home = (input.home ?? {}) as Record<string, unknown>
  const footer = (input.footer ?? {}) as Record<string, unknown>
  const about = (input.about ?? {}) as Record<string, unknown>

  const fallback = defaultContent

  const products: Product[] = Array.isArray(input.products)
    ? (input.products as unknown[])
        .slice(0, 40)
        .map((entry): Product | null => {
          if (!entry || typeof entry !== 'object') return null
          const item = entry as Record<string, unknown>
          const name = clampText(item.name, 'Untitled piece', 120)
          if (!name) return null
          const slug = clampText(item.slug, name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), 80) || `piece-${Math.random().toString(36).slice(2, 7)}`
          const options =
            item.options && typeof item.options === 'object' && Array.isArray((item.options as { values?: unknown }).values)
              ? { name: clampText((item.options as { name?: unknown }).name, 'Size', 20), values: ((item.options as { values: unknown[] }).values.slice(0, 8).map((v) => clampText(v, 'M', 12))) }
              : undefined
          return {
            slug,
            name,
            price: clampNumber(item.price, 0, 0, 100000),
            category: clampText(item.category, 'accessories', 20) as Product['category'],
            image: clampText(item.image, '/images/hoodie.jpg', 500),
            short: clampText(item.short, '', 200),
            description: clampText(item.description, '', 2000),
            details: Array.isArray(item.details) ? (item.details as unknown[]).slice(0, 10).map((d) => clampText(d, '', 200)) : [],
            materials: clampText(item.materials, '', 500),
            badge: item.badge === 'New' || item.badge === 'Bestseller' || item.badge === 'Low stock' ? item.badge : undefined,
            featured: item.featured === true,
            options,
          }
        })
        .filter((product): product is Product => Boolean(product))
    : clone(fallback.products)

  const railItems: RailItem[] = baseRailItems.map((base, index) => {
    const entry = Array.isArray(input.railItems) ? (input.railItems as unknown[])[index] : undefined
    const item = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>
    return {
      ...base,
      name: clampText(item.name, base.name, 80),
      price: clampNumber(item.price, base.price, 0, 100000),
    }
  })

  return {
    brand: {
      name: clampText(brand.name, fallback.brand.name, 60),
      announcement: clampText(brand.announcement, fallback.brand.announcement, 160),
      footerNote: clampText(brand.footerNote, fallback.brand.footerNote, 160),
    },
    shipping: { freeAt: clampNumber(shipping.freeAt, fallback.shipping.freeAt, 0, 10000) },
    theme: {
      accent: clampColor(theme.accent, fallback.theme.accent),
      bg: clampColor(theme.bg, fallback.theme.bg),
      fg: clampColor(theme.fg, fallback.theme.fg),
    },
    home: {
      eyebrow: clampText(home.eyebrow, fallback.home.eyebrow, 120),
      titleTop: clampText(home.titleTop, fallback.home.titleTop, 60),
      titleBottom: clampText(home.titleBottom, fallback.home.titleBottom, 60),
      intro: clampText(home.intro, fallback.home.intro, 600),
      primaryCta: clampText(home.primaryCta, fallback.home.primaryCta, 40),
      secondaryCta: clampText(home.secondaryCta, fallback.home.secondaryCta, 40),
      editorialEyebrow: clampText(home.editorialEyebrow, fallback.home.editorialEyebrow, 60),
      editorialTitle: clampText(home.editorialTitle, fallback.home.editorialTitle, 160),
      editorialBody: clampText(home.editorialBody, fallback.home.editorialBody, 1200),
    },
    footer: {
      headline: clampText(footer.headline, fallback.footer.headline, 160),
      note: clampText(footer.note, fallback.footer.note, 300),
    },
    about: {
      eyebrow: clampText(about.eyebrow, fallback.about.eyebrow, 60),
      title: clampText(about.title, fallback.about.title, 160),
      lead: clampText(about.lead, fallback.about.lead, 200),
      body: clampText(about.body, fallback.about.body, 4000),
    },
    products: products.length ? products : clone(fallback.products),
    railItems,
  }
}
