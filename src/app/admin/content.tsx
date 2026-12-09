import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import type { Product } from '../../data/products'
import { getAdminKey } from './auth'
import { allRailProductsIn, clone, defaultContent, railCatalogue, resolveProductIn, sanitizeContent, type SiteContent } from './content-model'

export { defaultContent, sanitizeContent, clone as cloneContent }
export type { SiteContent }

/** Fast paint for repeat visits; the Worker's saved copy always wins on load. */
const CACHE_KEY = 'hell-fit-content-cache-v2'
const LEGACY_KEY = 'hell-fit-content-v1'
const SAVE_DELAY = 700

let snapshot: SiteContent = defaultContent

export const getContent = () => snapshot

/** Used by the cart and product pages so edits resolve everywhere. */
export const resolveProduct = (slug: string): Product | undefined => resolveProductIn(snapshot, slug)

export function allRailProducts(content: SiteContent = snapshot): Product[] {
  return allRailProductsIn(content)
}

function loadCache(): SiteContent {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return clone(defaultContent)
    return sanitizeContent(JSON.parse(raw)) ?? clone(defaultContent)
  } catch {
    return clone(defaultContent)
  }
}

const isDarkColor = (hex: string) => {
  const value = Number.parseInt(hex.slice(1), 16)
  const r = (value >> 16) & 255
  const g = (value >> 8) & 255
  const b = value & 255
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.5
}

function applyTheme(theme: SiteContent['theme']) {
  const style = document.documentElement.style
  const { accent, bg, fg } = theme
  style.setProperty('--color-accent', accent)
  style.setProperty('--color-accent-soft', `color-mix(in srgb, ${accent} 20%, ${bg})`)
  style.setProperty('--color-bg', bg)
  style.setProperty('--color-fg', fg)
  // Surfaces are translucent so the glass layers keep working after a theme edit.
  style.setProperty('--color-surface', `color-mix(in srgb, ${fg} 6%, transparent)`)
  style.setProperty('--color-surface-2', `color-mix(in srgb, ${fg} 10%, transparent)`)
  style.setProperty('--color-line', `color-mix(in srgb, ${fg} 11%, transparent)`)
  style.setProperty('--color-line-strong', `color-mix(in srgb, ${fg} 22%, transparent)`)
  style.setProperty('--glass-highlight', `color-mix(in srgb, ${fg} 24%, transparent)`)
  style.setProperty('--glass-hairline', `color-mix(in srgb, ${fg} 13%, transparent)`)
  style.setProperty('--color-accent-soft', `color-mix(in srgb, ${accent} 16%, transparent)`)
  style.setProperty('--color-muted', `color-mix(in srgb, ${fg} 66%, ${bg})`)
  style.setProperty('--color-faint', `color-mix(in srgb, ${fg} 48%, ${bg})`)
  document.documentElement.style.colorScheme = isDarkColor(bg) ? 'dark' : 'light'
}

export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

interface ContentContextValue {
  content: SiteContent
  update: (recipe: (current: SiteContent) => SiteContent) => void
  replace: (next: SiteContent) => void
  reset: () => void
  saveState: SaveState
  saveError: string
  retrySave: () => void
  serverBacked: boolean
}

const ContentContext = createContext<ContentContextValue | null>(null)

export function SiteContentProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState<SiteContent>(loadCache)
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [saveError, setSaveError] = useState('')
  const [serverBacked, setServerBacked] = useState(false)
  const current = useRef(content)
  const timer = useRef<number | null>(null)

  useEffect(() => {
    current.current = content
    snapshot = content
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(content))
    } catch {
      /* storage full or disabled: the server copy is still authoritative */
    }
    applyTheme(content.theme)
  }, [content])

  // The Worker is the source of truth for every visitor, including this browser.
  useEffect(() => {
    try {
      localStorage.removeItem(LEGACY_KEY)
    } catch {
      /* ignore */
    }
    let cancelled = false
    void (async () => {
      try {
        const response = await fetch('/api/content', { cache: 'no-store' })
        if (!response.ok) return
        const body = (await response.json().catch(() => null)) as { content?: unknown } | null
        if (cancelled) return
        setServerBacked(true)
        const next = body?.content == null ? clone(defaultContent) : sanitizeContent(body.content)
        if (!next) return
        current.current = next
        setContent(next)
      } catch {
        /* offline: keep the last cached copy */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current)
    },
    [],
  )

  const flush = useCallback(async (next: SiteContent) => {
    const key = getAdminKey()
    if (!key) {
      setSaveState('error')
      setSaveError('Unlock the developer panel with the passcode to publish changes.')
      return
    }
    setSaveState('saving')
    try {
      const response = await fetch('/api/admin/content', {
        method: 'PUT',
        headers: { 'content-type': 'application/json', 'x-admin-key': key },
        body: JSON.stringify({ content: next }),
      })
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null
        throw new Error(body?.error ?? `The server rejected the save (${response.status}).`)
      }
      setSaveState('saved')
      setSaveError('')
      setServerBacked(true)
    } catch (error) {
      setSaveState('error')
      setSaveError((error as Error).message || 'Could not reach the server.')
    }
  }, [])

  const commit = useCallback(
    (next: SiteContent) => {
      current.current = next
      setContent(next)
      setSaveState('saving')
      if (timer.current) window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => {
        timer.current = null
        void flush(current.current)
      }, SAVE_DELAY)
    },
    [flush],
  )

  const update = useCallback((recipe: (current: SiteContent) => SiteContent) => commit(recipe(current.current)), [commit])
  const replace = useCallback((next: SiteContent) => commit(next), [commit])
  const reset = useCallback(() => commit(clone(defaultContent)), [commit])
  const retrySave = useCallback(() => {
    if (timer.current) {
      window.clearTimeout(timer.current)
      timer.current = null
    }
    void flush(current.current)
  }, [flush])

  const value = useMemo<ContentContextValue>(
    () => ({ content, update, replace, reset, saveState, saveError, retrySave, serverBacked }),
    [content, update, replace, reset, saveState, saveError, retrySave, serverBacked],
  )
  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>
}

export function useContent(): ContentContextValue {
  const context = useContext(ContentContext)
  if (!context) throw new Error('useContent outside SiteContentProvider')
  return context
}

export { railCatalogue }
