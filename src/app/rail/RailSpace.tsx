import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'

import { RAIL_ORDER } from '../../data/rail'
import { Rail } from './Rail'

const ease = [0.16, 1, 0.3, 1] as const
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * The rail in its own space. Opened from the shop with a button; the engine is
 * only mounted while the space is on screen, so it gets a clean fresh layout.
 */
export function RailSpace({ open, onClose }: { open: boolean; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  // Keyboard focus stays inside the space while it is open.
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null

    const focusable = () => {
      const root = panel.current
      if (!root) return []
      return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden',
      )
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      const items = focusable()
      const first = items[0]
      const last = items[items.length - 1]
      if (!first || !last) {
        event.preventDefault()
        panel.current?.focus()
        return
      }
      const active = document.activeElement as HTMLElement | null
      if (!active || !panel.current?.contains(active)) {
        event.preventDefault()
        first.focus()
        return
      }
      if (event.shiftKey && active === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown, true)
    const timer = window.setTimeout(() => closeButton.current?.focus(), 80)

    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      window.clearTimeout(timer)
      if (previous?.isConnected) previous.focus()
    }
  }, [open])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[100] flex"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3, ease }}
          role="dialog"
          aria-modal="true"
          aria-label="The rail"
        >
          <button type="button" tabIndex={-1} aria-label="Close the rail" onClick={onClose} className="absolute inset-0 bg-black/60 backdrop-blur-2xl" />

          <motion.div
            ref={panel}
            data-rail-overlay
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.962, y: 30, filter: 'blur(18px)' }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.97, y: 18, filter: 'blur(12px)' }}
            transition={{ duration: 0.62, ease }}
            className="glass-panel relative m-2 flex-1 overflow-hidden rounded-dialog outline-none sm:m-4"
            style={{ transformOrigin: '50% 42%' }}
          >
            <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-3 p-4 sm:p-5">
              <div className="glass-chip pointer-events-auto rounded-[14px] px-3.5 py-2">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-accent">The rail</p>
                <p className="mt-0.5 text-[12.5px] text-muted">{RAIL_ORDER.length} pieces · drag or scroll · tap to look closer</p>
              </div>
              <button
                ref={closeButton}
                type="button"
                onClick={onClose}
                aria-label="Close the rail"
                className="glass-btn pointer-events-auto grid size-11 shrink-0 place-items-center rounded-full text-fg"
              >
                <X className="size-4.5" />
              </button>
            </header>

            <div className="absolute inset-0">
              <Rail />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
