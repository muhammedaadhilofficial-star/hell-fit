import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Download, Fingerprint, ImagePlus, KeyRound, Loader2, Lock, Plus, RotateCcw, Sparkles, Trash2, Upload, X } from 'lucide-react'

import type { Category, Product } from '../../data/products'
import { getAdminKey, sha256 } from './auth'
import { cloneContent, sanitizeContent, useContent, type SiteContent } from './content'
import { ImageUpload } from './ImageUpload'
import { screenshotToDataUrl } from './image'
import { passkeyAvailable, passkeyMessage, passkeysSupported, registerPasskey, unlockWithPasskey } from './passkey'

const TABS = ['Content', 'Products', 'Rail', 'Look', 'Access', 'Assistant'] as const
type Tab = (typeof TABS)[number]

const inputClass = 'glass-field h-11 w-full rounded-[11px] px-3 text-[14px] text-fg outline-none'
const areaClass = 'glass-field w-full rounded-[11px] p-3 text-[14px] leading-relaxed text-fg outline-none'
const labelClass = 'mb-1.5 block text-[12px] font-medium uppercase tracking-[0.12em] text-muted'
const buttonClass =
  'glass-btn inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[11px] px-4 text-[14px] text-fg transition-colors hover:text-accent disabled:opacity-50'

const CATEGORIES: Category[] = ['hoodies', 'tees', 'outerwear', 'bottoms', 'accessories', 'tailoring']

/* ------------------------------------------------------------------ gate */

export function AdminGate({ onPassed, onClose }: { onPassed: (key: string) => void; onClose: () => void }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [fingerprintReady, setFingerprintReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    void passkeyAvailable().then((ready) => {
      if (!cancelled) setFingerprintReady(ready)
    })
    return () => {
      cancelled = true
    }
  }, [])

  async function useFingerprint() {
    setBusy(true)
    setError('')
    try {
      onPassed(await unlockWithPasskey())
      return
    } catch (caught) {
      setError(passkeyMessage(caught))
    }
    setBusy(false)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const key = await sha256(code.trim())
    try {
      const response = await fetch('/api/admin/verify', { method: 'POST', headers: { 'x-admin-key': key } })
      if (response.ok) {
        onPassed(key)
        return
      }
      const body = (await response.json().catch(() => null)) as { error?: string } | null
      setError(response.status === 401 ? 'Wrong passcode.' : body?.error ?? `The server refused access (${response.status}).`)
    } catch {
      setError('Could not reach the server. Check the connection and try again.')
    }
    setBusy(false)
  }

  return (
    <div className="fixed inset-0 z-[130] grid place-items-center bg-black/70 p-5 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Developer access">
      <form onSubmit={submit} className="glass-panel w-full max-w-sm rounded-dialog p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-accent">
            <Lock className="size-4" />
            <p className="text-[12px] font-semibold uppercase tracking-[0.16em]">Developer access</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-11 place-items-center rounded-[10px] text-muted hover:bg-surface-2 hover:text-fg">
            <X className="size-4" />
          </button>
        </div>
        <p className="mt-4 text-[14px] leading-relaxed text-muted">This area edits the site and is not for customers. Enter the developer passcode.</p>
        <label className="mt-5 block">
          <span className={labelClass}>Passcode</span>
          <input
            type="password"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            autoFocus
            autoComplete="current-password"
            className={inputClass}
            placeholder="••••••••"
          />
        </label>
        {error && <p className="mt-2 text-[13px] text-accent">{error}</p>}
        <button type="submit" disabled={busy || !code.trim()} className="btn-primary mt-5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] text-[15px] font-semibold text-white disabled:opacity-50">
          {busy && <Loader2 className="size-4 animate-spin" />}
          Unlock panel
        </button>
        {fingerprintReady && (
          <>
            <div className="my-3 flex items-center gap-3 text-[11px] uppercase tracking-[0.16em] text-faint">
              <span className="h-px flex-1 bg-white/10" />
              or
              <span className="h-px flex-1 bg-white/10" />
            </div>
            <button
              type="button"
              onClick={useFingerprint}
              disabled={busy}
              className="glass-btn flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] text-[15px] font-medium text-fg disabled:opacity-50"
            >
              <Fingerprint className="size-4" />
              Use fingerprint or Face ID
            </button>
          </>
        )}
      </form>
    </div>
  )
}

/* ----------------------------------------------------------------- panel */

export function AdminPanel({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('Content')
  const { content, reset, replace, saveState, saveError, retrySave } = useContent()
  const [previous, setPrevious] = useState<SiteContent | null>(null)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [])

  return (
    <div className="fixed inset-0 z-[120] flex flex-col bg-[color-mix(in_srgb,var(--color-bg)_90%,transparent)] text-fg backdrop-blur-2xl" role="dialog" aria-modal="true" aria-label="Developer panel">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-white/[0.03] px-4 py-3 sm:px-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Developer only</p>
          <h2 className="font-display text-[24px] leading-none">Site panel</h2>
        </div>
        <button type="button" onClick={onClose} className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] border border-line-strong px-4 text-[14px] hover:border-accent hover:text-accent">
          <X className="size-4" /> Close
        </button>
      </header>

      <nav className="scrollbar-none flex shrink-0 gap-1 overflow-x-auto border-b border-white/10 px-2 py-2 sm:px-4">
        {TABS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            aria-current={tab === item ? 'page' : undefined}
            className={`min-h-[44px] shrink-0 rounded-[8px] px-3 text-[14px] transition-colors ${
              tab === item ? 'glass-chip text-fg' : 'text-muted hover:text-fg'
            }`}
          >
            {item}
          </button>
        ))}
      </nav>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[900px] px-4 py-6 sm:px-6">
          {tab === 'Content' && <ContentTab />}
          {tab === 'Products' && <ProductsTab />}
          {tab === 'Rail' && <RailTab />}
          {tab === 'Look' && <LookTab />}
          {tab === 'Access' && <AccessTab />}
          {tab === 'Assistant' && (
            <AssistantTab
              onApply={(next) => {
                setPrevious(cloneContent(content))
                replace(next)
                setTab('Content')
              }}
            />
          )}
        </div>
      </div>

      <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t border-white/10 bg-white/[0.03] px-4 py-3 text-[12px] text-muted sm:px-6">
        <span className={`mr-auto ${saveState === 'error' ? 'text-accent' : ''}`} role="status">
          {saveState === 'saving'
            ? 'Saving to the server…'
            : saveState === 'saved'
              ? 'Saved — customers see these changes.'
              : saveState === 'error'
                ? `Not saved: ${saveError}`
                : 'Edits are saved to the server automatically.'}
        </span>
        {saveState === 'error' && (
          <button type="button" className={buttonClass} onClick={retrySave}>
            <RotateCcw className="size-4" /> Retry save
          </button>
        )}
        {previous && (
          <button
            type="button"
            className={buttonClass}
            onClick={() => {
              replace(previous)
              setPrevious(null)
            }}
          >
            <RotateCcw className="size-4" /> Undo AI change
          </button>
        )}
        <button type="button" className={buttonClass} onClick={() => downloadContent(content)}>
          <Download className="size-4" /> Export
        </button>
        <label className={`${buttonClass} cursor-pointer`}>
          <Upload className="size-4" /> Import
          <input
            type="file"
            accept="application/json"
            className="sr-only"
            onChange={async (event) => {
              const file = event.target.files?.[0]
              if (!file) return
              try {
                const parsed = sanitizeContent(JSON.parse(await file.text()))
                if (!parsed) throw new Error('bad file')
                replace(parsed)
              } catch {
                window.alert('That file is not a valid Hell Fit content export.')
              } finally {
                event.target.value = ''
              }
            }}
          />
        </label>
        <button
          type="button"
          className={buttonClass}
          onClick={() => {
            if (window.confirm('Reset all content edits back to the shipped defaults?')) {
              setPrevious(cloneContent(content))
              reset()
            }
          }}
        >
          Reset
        </button>
      </footer>
    </div>
  )
}

/* --------------------------------------------------------------- fields */

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[12px] text-faint">{hint}</span>}
    </label>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-8">
      <h3 className="mb-3 border-b border-white/10 pb-2 text-[13px] font-semibold uppercase tracking-[0.14em] text-muted">{title}</h3>
      <div className="grid gap-4">{children}</div>
    </section>
  )
}

/* -------------------------------------------------------------- content */

function ContentTab() {
  const { content, update } = useContent()

  return (
    <div>
      <Section title="Brand">
        <Field label="Store name">
          <input className={inputClass} value={content.brand.name} onChange={(event) => update((c) => ({ ...c, brand: { ...c.brand, name: event.target.value } }))} />
        </Field>
        <Field label="Announcement bar">
          <input
            className={inputClass}
            value={content.brand.announcement}
            onChange={(event) => update((c) => ({ ...c, brand: { ...c.brand, announcement: event.target.value } }))}
          />
        </Field>
        <Field label="Footer note">
          <input
            className={inputClass}
            value={content.brand.footerNote}
            onChange={(event) => update((c) => ({ ...c, brand: { ...c.brand, footerNote: event.target.value } }))}
          />
        </Field>
        <Field label="Free shipping threshold ($)">
          <input
            type="number"
            min={0}
            className={inputClass}
            value={content.shipping.freeAt}
            onChange={(event) => update((c) => ({ ...c, shipping: { freeAt: Number(event.target.value) || 0 } }))}
          />
        </Field>
      </Section>

      <Section title="Home hero">
        <Field label="Eyebrow">
          <input className={inputClass} value={content.home.eyebrow} onChange={(event) => update((c) => ({ ...c, home: { ...c.home, eyebrow: event.target.value } }))} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Headline, first line">
            <input className={inputClass} value={content.home.titleTop} onChange={(event) => update((c) => ({ ...c, home: { ...c.home, titleTop: event.target.value } }))} />
          </Field>
          <Field label="Headline, accent line">
            <input className={inputClass} value={content.home.titleBottom} onChange={(event) => update((c) => ({ ...c, home: { ...c.home, titleBottom: event.target.value } }))} />
          </Field>
        </div>
        <Field label="Intro paragraph">
          <textarea rows={3} className={areaClass} value={content.home.intro} onChange={(event) => update((c) => ({ ...c, home: { ...c.home, intro: event.target.value } }))} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Primary button">
            <input className={inputClass} value={content.home.primaryCta} onChange={(event) => update((c) => ({ ...c, home: { ...c.home, primaryCta: event.target.value } }))} />
          </Field>
          <Field label="Secondary button">
            <input className={inputClass} value={content.home.secondaryCta} onChange={(event) => update((c) => ({ ...c, home: { ...c.home, secondaryCta: event.target.value } }))} />
          </Field>
        </div>
      </Section>

      <Section title="Home editorial">
        <Field label="Eyebrow">
          <input className={inputClass} value={content.home.editorialEyebrow} onChange={(event) => update((c) => ({ ...c, home: { ...c.home, editorialEyebrow: event.target.value } }))} />
        </Field>
        <Field label="Heading">
          <input className={inputClass} value={content.home.editorialTitle} onChange={(event) => update((c) => ({ ...c, home: { ...c.home, editorialTitle: event.target.value } }))} />
        </Field>
        <Field label="Body">
          <textarea rows={4} className={areaClass} value={content.home.editorialBody} onChange={(event) => update((c) => ({ ...c, home: { ...c.home, editorialBody: event.target.value } }))} />
        </Field>
      </Section>

      <Section title="Footer">
        <Field label="Newsletter heading">
          <input className={inputClass} value={content.footer.headline} onChange={(event) => update((c) => ({ ...c, footer: { ...c.footer, headline: event.target.value } }))} />
        </Field>
        <Field label="Newsletter note">
          <textarea rows={2} className={areaClass} value={content.footer.note} onChange={(event) => update((c) => ({ ...c, footer: { ...c.footer, note: event.target.value } }))} />
        </Field>
      </Section>

      <Section title="Story page">
        <Field label="Eyebrow">
          <input className={inputClass} value={content.about.eyebrow} onChange={(event) => update((c) => ({ ...c, about: { ...c.about, eyebrow: event.target.value } }))} />
        </Field>
        <Field label="Page title">
          <input className={inputClass} value={content.about.title} onChange={(event) => update((c) => ({ ...c, about: { ...c.about, title: event.target.value } }))} />
        </Field>
        <Field label="Pull quote">
          <input className={inputClass} value={content.about.lead} onChange={(event) => update((c) => ({ ...c, about: { ...c.about, lead: event.target.value } }))} />
        </Field>
        <Field label="Body" hint="Separate paragraphs with a blank line.">
          <textarea rows={8} className={areaClass} value={content.about.body} onChange={(event) => update((c) => ({ ...c, about: { ...c.about, body: event.target.value } }))} />
        </Field>
      </Section>
    </div>
  )
}

/* ------------------------------------------------------------- products */

function ProductsTab() {
  const { content, update } = useContent()

  const setProduct = (index: number, patch: Partial<Product>) =>
    update((current) => ({ ...current, products: current.products.map((product, i) => (i === index ? { ...product, ...patch } : product)) }))

  return (
    <div>
      <button
        type="button"
        className={`${buttonClass} mb-5`}
        onClick={() =>
          update((current) => ({
            ...current,
            products: [
              {
                slug: `new-piece-${Date.now().toString(36)}`,
                name: 'New piece',
                price: 100,
                category: 'tees',
                image: '/images/tee.jpg',
                short: '',
                description: '',
                details: [],
                materials: '',
                options: { name: 'Size', values: ['S', 'M', 'L', 'XL'] },
              },
              ...current.products,
            ],
          }))
        }
      >
        <Plus className="size-4" /> Add product
      </button>

      <div className="grid gap-3">
        {content.products.map((product, index) => (
          <details key={product.slug + index} className="glass-card overflow-hidden">
            <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-3 px-4 text-[14px]">
              <span className="min-w-0 flex-1 truncate font-medium">{product.name}</span>
              <span className="shrink-0 tabular-nums text-muted">${product.price}</span>
            </summary>
                          <div className="grid gap-4 border-t border-white/10 p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Name">
                  <input className={inputClass} value={product.name} onChange={(event) => setProduct(index, { name: event.target.value })} />
                </Field>
                <Field label="Price ($)">
                  <input type="number" min={0} className={inputClass} value={product.price} onChange={(event) => setProduct(index, { price: Number(event.target.value) || 0 })} />
                </Field>
              </div>
              <Field label="Short line (card subtitle)">
                <input className={inputClass} value={product.short} onChange={(event) => setProduct(index, { short: event.target.value })} />
              </Field>
              <Field label="Description">
                <textarea rows={3} className={areaClass} value={product.description} onChange={(event) => setProduct(index, { description: event.target.value })} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Category">
                  <select className={inputClass} value={product.category} onChange={(event) => setProduct(index, { category: event.target.value as Category })}>
                    {CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Badge">
                  <select
                    className={inputClass}
                    value={product.badge ?? ''}
                    onChange={(event) => setProduct(index, { badge: (event.target.value || undefined) as Product['badge'] })}
                  >
                    <option value="">None</option>
                    <option value="New">New</option>
                    <option value="Bestseller">Bestseller</option>
                    <option value="Low stock">Low stock</option>
                  </select>
                </Field>
              </div>
              <Field label="Image" hint="A path in /images, a full URL, or upload a file to Storage.">
                <input className={inputClass} value={product.image} onChange={(event) => setProduct(index, { image: event.target.value })} />
                <ImageUpload slug={product.slug} onUploaded={(url) => setProduct(index, { image: url })} />
              </Field>
              <Field label="Sizes" hint="Comma separated, e.g. S, M, L, XL.">
                <input
                  className={inputClass}
                  value={product.options?.values.join(', ') ?? ''}
                  onChange={(event) =>
                    setProduct(index, {
                      options: {
                        name: product.options?.name ?? 'Size',
                        values: event.target.value
                          .split(',')
                          .map((value) => value.trim())
                          .filter(Boolean),
                      },
                    })
                  }
                />
              </Field>
              <Field label="Materials and care">
                <input className={inputClass} value={product.materials} onChange={(event) => setProduct(index, { materials: event.target.value })} />
              </Field>
              <Field label="Details" hint="One line each.">
                <textarea
                  rows={3}
                  className={areaClass}
                  value={product.details.join('\n')}
                  onChange={(event) => setProduct(index, { details: event.target.value.split('\n').filter((line) => line.trim()) })}
                />
              </Field>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex min-h-[44px] items-center gap-2 text-[14px]">
                  <input
                    type="checkbox"
                    checked={Boolean(product.featured)}
                    onChange={(event) => setProduct(index, { featured: event.target.checked })}
                    className="size-4 accent-[var(--color-accent)]"
                  />
                  Featured on the home page
                </label>
                <button
                  type="button"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] border border-line-strong px-4 text-[13px] text-muted transition-colors hover:border-accent hover:text-accent"
                  onClick={() => {
                    if (!window.confirm(`Delete “${product.name}” from the catalogue?`)) return
                    update((current) => ({ ...current, products: current.products.filter((_, i) => i !== index) }))
                  }}
                >
                  <Trash2 className="size-4" /> Delete
                </button>
              </div>
            </div>
          </details>
        ))}
      </div>
    </div>
  )
}

/* ----------------------------------------------------------------- rail */

function RailTab() {
  const { content, update } = useContent()

  return (
    <div>
      <p className="mb-5 text-[13px] leading-relaxed text-muted">
        The rail’s eight garments. Names and prices update the hanging pieces, the price tags, the quick-view and the cart.
      </p>
      <div className="grid gap-3">
        {content.railItems.map((item, index) => (
          <div key={item.slug} className="glass-card grid gap-3 p-4 sm:grid-cols-[1fr_130px]">
            <Field label={`Garment ${index + 1}`}>
              <input
                className={inputClass}
                value={item.name}
                onChange={(event) =>
                  update((current) => ({
                    ...current,
                    railItems: current.railItems.map((entry, i) => (i === index ? { ...entry, name: event.target.value } : entry)),
                  }))
                }
              />
            </Field>
            <Field label="Price ($)">
              <input
                type="number"
                min={0}
                className={inputClass}
                value={item.price}
                onChange={(event) =>
                  update((current) => ({
                    ...current,
                    railItems: current.railItems.map((entry, i) => (i === index ? { ...entry, price: Number(event.target.value) || 0 } : entry)),
                  }))
                }
              />
            </Field>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ----------------------------------------------------------------- look */

function LookTab() {
  const { content, update } = useContent()
  const colors: { key: keyof SiteContent['theme']; label: string }[] = [
    { key: 'accent', label: 'Accent' },
    { key: 'bg', label: 'Background' },
    { key: 'fg', label: 'Text' },
  ]

  return (
    <div>
      <p className="mb-5 text-[13px] leading-relaxed text-muted">
        The site’s palette. Surfaces, lines and muted text are derived from these three so the rest of the shop stays readable.
      </p>
      <div className="grid gap-4 sm:grid-cols-3">
        {colors.map(({ key, label }) => (
          <Field key={key} label={label}>
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label={label}
                className="size-11 shrink-0 rounded-[8px] border border-line-strong bg-surface p-1"
                value={content.theme[key]}
                onChange={(event) => update((current) => ({ ...current, theme: { ...current.theme, [key]: event.target.value } }))}
              />
              <input
                className={inputClass}
                value={content.theme[key]}
                onChange={(event) => update((current) => ({ ...current, theme: { ...current.theme, [key]: event.target.value } }))}
              />
            </div>
          </Field>
        ))}
      </div>
    </div>
  )
}

/* --------------------------------------------------------------- access */

function AccessTab() {
  const key = getAdminKey()
  const [items, setItems] = useState<{ id: string; label: string; createdAt: number }[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/admin/passkeys', { headers: { 'x-admin-key': key }, cache: 'no-store' })
      if (!response.ok) throw new Error('Could not load the saved fingerprints.')
      const body = (await response.json()) as { passkeys?: { id: string; label: string; createdAt: number }[] }
      setItems(body.passkeys ?? [])
    } catch (caught) {
      setItems([])
      setError((caught as Error).message)
    }
  }, [key])

  useEffect(() => {
    void load()
  }, [load])

  async function add() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await registerPasskey()
      setNotice('Fingerprint saved. The panel opens with it from now on.')
      await load()
    } catch (caught) {
      setError(passkeyMessage(caught))
    }
    setBusy(false)
  }

  async function remove(id: string) {
    if (!window.confirm('Remove this fingerprint? The passcode still works.')) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/admin/passkeys/remove', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-admin-key': key },
        body: JSON.stringify({ id }),
      })
      if (!response.ok) throw new Error('Could not remove that fingerprint.')
      await load()
    } catch (caught) {
      setError((caught as Error).message)
    }
    setBusy(false)
  }

  return (
    <div>
      <div className="glass-card mb-5 flex items-start gap-3 p-4">
        <Fingerprint className="mt-0.5 size-4 shrink-0 text-accent" />
        <p className="text-[13px] leading-relaxed text-muted">
          Add this device’s fingerprint (or Face ID / screen lock) so the panel opens without typing the passcode. The key never leaves the device: the worker checks
          the signature before it unlocks anything. The passcode stays as a backup.
        </p>
      </div>

      {!passkeysSupported() && <p className="mb-3 text-[13px] text-accent">This browser does not offer fingerprint unlock — use the passcode.</p>}

      <button type="button" className={buttonClass} onClick={add} disabled={busy || !passkeysSupported()}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Fingerprint className="size-4" />}
        Add this device
      </button>

      {error && <p className="mt-3 text-[13px] text-accent">{error}</p>}
      {notice && <p className="mt-3 text-[13px] text-fg">{notice}</p>}

      <div className="mt-7">
        <p className="mb-2 text-[12px] font-medium uppercase tracking-[0.12em] text-muted">Saved devices</p>
        {items === null ? (
          <p className="text-[13px] text-faint">Loading…</p>
        ) : items.length === 0 ? (
          <p className="text-[13px] text-faint">No fingerprint saved yet. The passcode is the only way in.</p>
        ) : (
          <ul className="grid gap-2">
            {items.map((item) => (
              <li key={item.id} className="glass-card flex items-center gap-3 p-3">
                <KeyRound className="size-4 shrink-0 text-muted" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px]">{item.label}</span>
                  <span className="block text-[12px] text-faint">Added {new Date(item.createdAt).toLocaleDateString()}</span>
                </span>
                <button type="button" className={buttonClass} onClick={() => remove(item.id)} disabled={busy}>
                  <Trash2 className="size-4" /> Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------ assistant */

function AssistantTab({ onApply }: { onApply: (next: SiteContent, summary: string) => void }) {
  const { content } = useContent()
  const [instruction, setInstruction] = useState('')
  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'ready'>('idle')
  const [message, setMessage] = useState('')
  const [errorCode, setErrorCode] = useState('')
  const [pending, setPending] = useState<{ summary: string; content: SiteContent } | null>(null)
  const [shot, setShot] = useState<{ url: string; name: string } | null>(null)
  const [shotError, setShotError] = useState('')
  const abort = useRef<AbortController | null>(null)
  const [quota, setQuota] = useState<{ limit: number; used: number; remaining: number; configured: boolean; paused: boolean } | null>(null)

  useEffect(() => {
    const key = getAdminKey()
    if (!key) return
    let cancelled = false
    fetch('/api/admin/verify', { method: 'POST', headers: { 'x-admin-key': key } })
      .then((response) => (response.ok ? (response.json() as Promise<{ ai?: { limit: number; used: number; remaining: number; configured: boolean; paused: boolean } }>) : null))
      .then((body) => {
        if (!cancelled && body?.ai) setQuota(body.ai)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  async function takeScreenshot(file: File | undefined) {
    if (!file) return
    setShotError('')
    try {
      setShot({ url: await screenshotToDataUrl(file), name: file.name })
    } catch (error) {
      setShotError((error as Error).message)
    }
  }

  async function run(event: FormEvent) {
    event.preventDefault()
    if (!instruction.trim() && !shot) return
    setStatus('loading')
    setMessage('')
    setErrorCode('')
    setPending(null)
    abort.current?.abort()
    abort.current = new AbortController()
    try {
      const response = await fetch('/api/admin/assistant', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-admin-key': getAdminKey() },
        body: JSON.stringify({
          instruction: instruction.trim() || 'Recreate the attached screenshot as this store.',
          content,
          ...(shot ? { image: shot.url } : {}),
        }),
        signal: abort.current.signal,
      })
      const body = (await response.json().catch(() => ({}))) as { summary?: string; content?: unknown; error?: string; code?: string }
      if (!response.ok) {
        setStatus('error')
        setErrorCode(body.code ?? '')
        setMessage(body.error ?? `The assistant failed (${response.status}).`)
        return
      }
      const next = sanitizeContent(body.content)
      if (!next) {
        setStatus('error')
        setMessage('The assistant returned content in the wrong shape, so nothing was applied.')
        return
      }
      setPending({ summary: body.summary || 'Updated the site content.', content: next })
      setQuota((current) => (current ? { ...current, used: current.used + 1, remaining: Math.max(0, current.remaining - 1) } : current))
      setStatus('ready')
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') return
      setStatus('error')
      setMessage('Could not reach the assistant. Check the connection and try again.')
    }
  }

  return (
    <div>
      <div className="glass-card mb-5 flex items-start gap-3 p-4">
        <Sparkles className="mt-0.5 size-4 shrink-0 text-accent" />
        <p className="text-[13px] leading-relaxed text-muted">
          Describe a change in plain English. The assistant edits the site content: brand, copy, products, prices, the rail and the palette. It cannot rewrite
          the React source from the browser.
        </p>
      </div>

      <form onSubmit={run} className="grid gap-3">
        <div className="glass-card p-4">
          <p className={labelClass}>From a screenshot</p>
          {shot ? (
            <div className="mt-2 flex items-center gap-3">
              <img src={shot.url} alt="Uploaded screenshot" className="size-16 shrink-0 rounded-[10px] border border-white/10 object-cover" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px]">{shot.name}</p>
                <p className="mt-0.5 text-[12px] text-faint">The assistant will rebuild this look in the site content.</p>
              </div>
              <button type="button" onClick={() => setShot(null)} className="text-[13px] text-muted underline underline-offset-4 hover:text-fg">
                Remove
              </button>
            </div>
          ) : (
            <label className="glass-btn mt-2 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[11px] px-4 text-[13px] font-medium text-fg">
              <ImagePlus className="size-4" />
              Upload a screenshot
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(event) => {
                  void takeScreenshot(event.target.files?.[0])
                  event.target.value = ''
                }}
              />
            </label>
          )}
          <p className="mt-2 text-[12px] leading-relaxed text-faint">
            Drop in a store screenshot and the assistant matches its palette, headlines, copy and products inside this site’s layout. One request, no extra charge.
          </p>
          {shotError && <p className="mt-1 text-[12px] text-accent">{shotError}</p>}
        </div>

        <Field label="Instruction">
          <textarea
            rows={4}
            className={areaClass}
            placeholder="e.g. Make the hoodie $89 and change the hero headline to “Cut for the cold” — or leave this empty when you upload a screenshot"
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
          />
        </Field>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={status === 'loading' || (!instruction.trim() && !shot) || quota?.paused === true || quota?.remaining === 0}
            className={`${buttonClass} border-accent bg-accent text-white hover:border-accent hover:text-white`}
          >
            {status === 'loading' ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            {status === 'loading' ? 'Thinking…' : 'Ask assistant'}
          </button>
          <span className="text-[12px] text-faint">
            {quota
              ? `${quota.remaining} of ${quota.limit} assistant requests left today. Each one spends your API credits.`
              : 'Every request spends your own API credits.'}
          </span>
        </div>
      </form>

      {quota?.paused && <p className="mt-4 text-[13px] text-accent">The assistant is paused on the server (AI_PAUSED).</p>}
      {quota && quota.remaining === 0 && <p className="mt-4 text-[13px] text-accent">Today’s assistant budget is used up. It resets at midnight UTC.</p>}

      {status === 'error' && (
        <div className="mt-5 rounded-[12px] border border-accent/40 bg-accent/10 p-4 text-[13px] leading-relaxed">
          <p className="font-medium text-fg">{message}</p>
          {errorCode === 'truncated' && (
            <p className="mt-2 text-muted">
              Nothing on the site changed. The reply limit is about 6,000 tokens, and the assistant now returns only the sections it edits — so a shorter instruction,
              or a screenshot of just the area you want rebuilt, usually fits comfortably.
            </p>
          )}
          {message.toLowerCase().includes('not configured') && (
            <p className="mt-2 text-muted">
              Add <code className="text-fg">OPENAI_API_KEY</code> — your ChatGPT / OpenAI API key — in Settings → Project settings → Secrets (or{" "}
              <code className="text-fg">.env</code> for local development), restart, and try again. The key stays on the server; never paste it in chat.
            </p>
          )}
          {message.toLowerCase().includes('storage') && (
            <p className="mt-2 text-muted">
              Add a D1 database bound as <code className="text-fg">DB</code> for this site, then redeploy. The assistant will not run without it, because the
              daily request budget is stored there.
            </p>
          )}
        </div>
      )}

      {pending && (
        <div className="glass-card mt-5 p-4">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-muted">Proposed change</p>
          <p className="mt-2 text-[14px] leading-relaxed">{pending.summary}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              className={`${buttonClass} border-accent bg-accent text-white hover:border-accent hover:text-white`}
              onClick={() => {
                onApply(pending.content, pending.summary)
                setPending(null)
                setStatus('idle')
                setInstruction('')
                setShot(null)
              }}
            >
              Apply to site
            </button>
            <button type="button" className={buttonClass} onClick={() => setPending(null)}>
              Discard
            </button>
          </div>
        </div>
      )}

      {status === 'idle' && message && <p className="mt-4 text-[13px] text-muted">{message}</p>}
    </div>
  )
}

/* -------------------------------------------------------------- helpers */

function downloadContent(content: SiteContent) {
  const blob = new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'hell-fit-content.json'
  link.click()
  URL.revokeObjectURL(url)
}
