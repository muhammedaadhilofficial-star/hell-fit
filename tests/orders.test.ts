import { describe, expect, test } from 'bun:test'

import { buildOrderRecord, referenceFor } from '../src/app/firebase/orders'

const draft = {
  uid: 'user-1',
  email: 'Customer@Example.com ',
  lines: [
    { slug: 'hell-hoodie', name: 'Hell Hoodie', price: 128, quantity: 2, option: 'L' },
    { slug: 'boxy-tee', name: 'Boxy Tee', price: 48.5, quantity: 1 },
  ],
  subtotal: 304.5,
  shipping: 0,
  total: 304.5,
}

describe('referenceFor', () => {
  test('makes a short uppercase reference from a document id', () => {
    expect(referenceFor('aB3dEf9zzz')).toBe('HF-AB3DEF')
  })

  test('falls back when the id has no usable characters', () => {
    expect(referenceFor('---')).toBe('HF-ORDER')
  })
})

describe('buildOrderRecord', () => {
  test('snapshots lines, totals and owner', () => {
    const record = buildOrderRecord(draft, 'HF-ABC123')
    expect(record.uid).toBe('user-1')
    expect(record.email).toBe('customer@example.com')
    expect(record.status).toBe('pending')
    expect(record.reference).toBe('HF-ABC123')
    expect(record.lines).toHaveLength(2)
    expect(record.lines[0]).toEqual({ slug: 'hell-hoodie', name: 'Hell Hoodie', price: 128, quantity: 2, option: 'L' })
    expect(record.subtotal).toBe(304.5)
    expect(record.total).toBe(304.5)
    expect(record.itemCount).toBe(3)
  })

  test('rounds money to cents and recomputes the total', () => {
    const record = buildOrderRecord(
      { ...draft, lines: [{ slug: 'x', name: 'X', price: 10.005, quantity: 3 }], subtotal: 0, shipping: 8, total: 0 },
      'HF-ABC123',
    )
    expect(record.lines[0].price).toBe(10.01)
    expect(record.subtotal).toBe(30.03)
    expect(record.total).toBe(38.03)
  })

  test('rejects an ownerless order, bad email, empty bag and bad quantity', () => {
    expect(() => buildOrderRecord({ ...draft, uid: '' }, 'HF-ABC123')).toThrow()
    expect(() => buildOrderRecord({ ...draft, email: 'nope' }, 'HF-ABC123')).toThrow()
    expect(() => buildOrderRecord({ ...draft, lines: [] }, 'HF-ABC123')).toThrow()
    expect(() => buildOrderRecord({ ...draft, lines: [{ slug: 'x', name: 'X', price: 10, quantity: 0 }] }, 'HF-ABC123')).toThrow()
    expect(() => buildOrderRecord({ ...draft, lines: [{ slug: 'x', name: 'X', price: -1, quantity: 1 }] }, 'HF-ABC123')).toThrow()
  })

  test('never trusts a hand-made reference string', () => {
    expect(buildOrderRecord(draft, 'not-a-reference').reference).toBe('HF-PENDING')
  })
})
