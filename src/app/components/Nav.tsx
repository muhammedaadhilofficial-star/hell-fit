import { AnimatePresence, motion } from 'motion/react'
import { Menu, ShoppingBag, User, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'

import { useContent } from '../admin/content'
import { useAdmin } from '../admin/AdminProvider'
import { useAuth } from '../auth/AuthProvider'
import { useCart } from '../lib/cart'
import { cx } from '../lib/cx'

const links = [
  { to: '/shop', label: 'Shop' },
  { to: '/shop?category=hoodies', label: 'Hoodies' },
  { to: '/shop?category=tees', label: 'Tees' },
  { to: '/shop?category=outerwear', label: 'Outerwear' },
  { to: '/about', label: 'Story' },
  { to: '/app', label: 'App' },
]

export function Logo({ className, onTap }: { className?: string; onTap?: () => boolean }) {
  const { content } = useContent()
  return (
    <Link
      to="/"
      onClick={(event) => {
        if (onTap?.()) event.preventDefault()
      }}
      className={cx('inline-flex items-center gap-2', className)}
    >
      <svg viewBox="0 0 24 24" className="size-5 text-accent" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden>
        <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
      </svg>
      <span className="font-display text-[24px] leading-none tracking-[0.06em]">{content.brand.name}</span>
    </Link>
  )
}

export function Nav() {
  const cart = useCart()
  const admin = useAdmin()
  const auth = useAuth()
  const { content } = useContent()
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const location = useLocation()

  useEffect(() => setOpen(false), [location])
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <>
      <div className="relative z-40 flex h-9 items-center justify-center border-b border-white/10 bg-white/[0.04] px-4 text-center text-[11.5px] font-medium uppercase tracking-[0.16em] text-fg/75 backdrop-blur-xl">
        {content.brand.announcement}
      </div>
      <header className={cx('glass-bar sticky top-0 z-40 transition-shadow duration-300', scrolled && 'shadow-[0_20px_50px_-30px_rgba(0,0,0,0.95)]')}>
        <div className="mx-auto grid h-16 max-w-[1280px] grid-cols-[1fr_auto_1fr] items-center px-5 sm:px-8">
          <nav className="hidden items-center gap-1 lg:flex">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) =>
                  cx(
                    'inline-flex h-9 items-center rounded-[8px] px-3 text-[14px] transition-colors hover:bg-surface-2',
                    isActive && l.to === location.pathname + location.search ? 'text-fg' : 'text-muted hover:text-fg',
                  )
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
          <button type="button" aria-label="Menu" onClick={() => setOpen(true)} className="grid size-10 place-items-center rounded-control text-fg/85 transition-colors hover:bg-fg/10 lg:hidden">
            <Menu className="size-5" />
          </button>

          <Logo onTap={admin.registerLogoHit} />

          <div className="flex items-center justify-end gap-1">
            <Link to="/about" className="hidden h-9 items-center rounded-[8px] px-3 text-[14px] text-muted transition-colors hover:bg-surface-2 hover:text-fg sm:inline-flex lg:hidden">
              Story
            </Link>
            <Link
              to="/account"
              aria-label={auth.user ? `Account, ${auth.user.email}` : 'Account'}
              className="relative grid size-10 place-items-center rounded-control text-fg/85 transition-colors hover:bg-fg/10"
            >
              <User className="size-5" />
              {auth.user && <span className="round absolute right-2 top-2 size-1.5 rounded-full bg-accent" />}
            </Link>
            <button
              type="button"
              data-rail-cart-target
              aria-label={`Bag, ${cart.count} items`}
              onClick={() => cart.setOpen(true)}
              className="relative inline-flex h-10 items-center gap-2 rounded-control px-3 text-[14px] transition-colors hover:bg-fg/10"
            >
              <ShoppingBag className="size-5" />
              <span className="hidden sm:inline">Bag</span>
              <AnimatePresence>
                {cart.count > 0 && (
                  <motion.span
                    key={cart.count}
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    className="round grid min-w-5 place-items-center rounded-full bg-accent px-1.5 text-[11px] font-semibold tabular-nums text-bg"
                  >
                    {cart.count}
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-50 bg-black/60 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
            <motion.nav
              initial={{ x: -24, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -24, opacity: 0 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="glass-panel absolute inset-y-2 left-2 flex w-[300px] flex-col rounded-dialog p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <Logo />
                <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="grid size-10 place-items-center rounded-control hover:bg-surface-2">
                  <X className="size-5" />
                </button>
              </div>
              <ul className="mt-8 flex flex-col gap-1">
                {links.map((l) => (
                  <li key={l.to}>
                    <Link to={l.to} className="flex h-12 items-center rounded-control px-3 font-display text-[28px] hover:bg-surface-2">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </motion.nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
