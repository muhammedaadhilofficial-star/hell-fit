import { useEffect, useRef } from 'react'

import { railProducts } from '../../data/rail'
import { useContent } from '../admin/content'
import { useCart } from '../lib/cart'
import { RailEngine } from './engine'
import './rail.css'

/**
 * The Rail: a self-contained clothing-rail section. All behaviour lives in the
 * engine (one requestAnimationFrame loop); this component only owns the mount,
 * the existing cart connection and the cart-icon flight target.
 */
export function Rail() {
  const host = useRef<HTMLElement>(null)
  const cart = useCart()
  const { content } = useContent()
  const cartRef = useRef(cart)
  cartRef.current = cart
  const railItems = content.railItems

  useEffect(() => {
    const element = host.current
    if (!element) return
    const engine = new RailEngine(element, {
      items: railItems,
      onAddToCart: (slug, size) => {
        const product = railProducts.find((p) => p.slug === slug)
        if (product) cartRef.current.add(product, size)
      },
      onCloseCart: () => cartRef.current.setOpen(false),
      cartTarget: () => document.querySelector<HTMLElement>('[data-rail-cart-target]'),
    })
    engine.mount()
    return () => engine.destroy()
  }, [railItems])

  return <section id="rail-section" ref={host} aria-label="The rail — shop the collection" />
}
