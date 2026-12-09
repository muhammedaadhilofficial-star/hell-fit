/**
 * Order records are plain data, built and validated in one place so the same
 * rules apply in the browser, in tests, and in the Firestore security rules
 * (`firebase/firestore.rules`). Prices are snapshotted onto the order so a later
 * catalogue edit never rewrites history.
 */
export interface OrderLineInput {
  slug: string
  name: string
  price: number
  quantity: number
  option?: string
}

export interface OrderDraft {
  uid: string
  email: string
  lines: OrderLineInput[]
  subtotal: number
  shipping: number
  total: number
  currency?: string
}

export interface OrderLine extends OrderLineInput {
  price: number
  option?: string
}

export interface OrderRecord {
  uid: string
  email: string
  lines: OrderLine[]
  subtotal: number
  shipping: number
  total: number
  currency: string
  status: 'pending'
  reference: string
  itemCount: number
}

export interface StoredOrder {
  id: string
  reference: string
  total: number
  itemCount: number
  status: string
  createdAt: string
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const cents = (value: number) => Math.round(value * 100) / 100

/** Firestore document ids are long; a short human reference is nicer on a receipt. */
export function referenceFor(id: string) {
  const cleaned = id.replace(/[^a-z0-9]/gi, '').slice(0, 6).toUpperCase()
  return `HF-${cleaned || 'ORDER'}`
}

export function buildOrderRecord(draft: OrderDraft, reference: string): OrderRecord {
  if (!draft || typeof draft.uid !== 'string' || !draft.uid) throw new Error('Sign in before placing an order.')
  if (typeof draft.email !== 'string' || !EMAIL.test(draft.email.trim())) throw new Error('Enter a valid email address.')
  if (!Array.isArray(draft.lines) || draft.lines.length === 0 || draft.lines.length > 100) {
    throw new Error('Add between 1 and 100 items to your bag.')
  }

  const lines = draft.lines.map((line) => {
    if (!line || typeof line.slug !== 'string' || !line.slug) throw new Error('Check the items in your bag.')
    if (!Number.isFinite(line.price) || line.price < 0) throw new Error('Check the items in your bag.')
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 99) throw new Error('Check the items in your bag.')
    return {
      slug: line.slug.slice(0, 120),
      name: String(line.name || line.slug).slice(0, 120),
      price: cents(line.price),
      quantity: line.quantity,
      ...(line.option ? { option: String(line.option).slice(0, 40) } : {}),
    }
  })

  const subtotal = cents(lines.reduce((sum, line) => sum + line.price * line.quantity, 0))
  const shipping = cents(Math.max(0, Number.isFinite(draft.shipping) ? draft.shipping : 0))

  return {
    uid: draft.uid,
    email: draft.email.trim().toLowerCase(),
    lines,
    subtotal,
    shipping,
    total: cents(subtotal + shipping),
    currency: (draft.currency ?? 'usd').toLowerCase().slice(0, 3),
    status: 'pending',
    reference: /^HF-[A-Z0-9]{4,12}$/.test(reference) ? reference : 'HF-PENDING',
    itemCount: lines.reduce((count, line) => count + line.quantity, 0),
  }
}
