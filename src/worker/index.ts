import { Hono, type MiddlewareHandler } from 'hono'
import { bodyLimit } from 'hono/body-limit'

import { DEFAULT_PASSCODE_HASH } from '../app/admin/auth'
import { defaultContent, sanitizeContent, type SiteContent } from '../app/admin/content-model'
import { bytesEqual, concatBytes, coseToJwk, fromBase64Url, parseAttestationObject, parseAuthenticatorData, sha256Bytes, toBase64Url, verifyEs256 } from './webauthn'

// The Worker in front of the storefront. It stores the editable site content so
// every visitor sees the same site, and it is the only place that may call the
// developer assistant, so the model key and the spending limit stay server-side.
type Env = {
  ASSETS: Fetcher
  DB?: D1Database
  OPENAI_API_KEY?: string
  OPENAI_MODEL?: string
  /** API base, e.g. https://api.openai.com/v1. Any OpenAI-compatible chat endpoint works. */
  OPENAI_BASE_URL?: string
  ADMIN_KEY_HASH?: string
  AI_DAILY_LIMIT?: string
  AI_PAUSED?: string
}

type AppEnv = { Bindings: Env }

const app = new Hono<AppEnv>()

const tooLarge = (c: { json: (body: unknown, status: 413) => Response }) => c.json({ error: 'Request is too large.' }, 413)

app.use('/api/orders', bodyLimit({ maxSize: 16 * 1024, onError: tooLarge }))
app.use('/api/newsletter', bodyLimit({ maxSize: 16 * 1024, onError: tooLarge }))
app.use('/api/admin/content', bodyLimit({ maxSize: 512 * 1024, onError: tooLarge }))
app.use('/api/admin/passkeys/*', bodyLimit({ maxSize: 64 * 1024, onError: tooLarge }))
// Screenshots travel as base64 image data, so the assistant gets more room.
app.use('/api/admin/assistant', bodyLimit({ maxSize: 6 * 1024 * 1024, onError: tooLarge }))

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/* ------------------------------------------------------------ admin auth */

const HASH_PATTERN = /^[a-f0-9]{64}$/

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

let expectedCache: { source: string; hash: string } | null = null

/**
 * The panel sends the SHA-256 of the passcode. ADMIN_KEY_HASH may be that hash
 * or a plain secret (it is hashed here), so either form works as a project
 * secret. The shipped default only exists so local development works.
 */
async function adminKeyHash(configured: string | undefined) {
  const source = configured?.trim() || DEFAULT_PASSCODE_HASH
  const entry = expectedCache?.source === source ? expectedCache : (expectedCache = { source, hash: HASH_PATTERN.test(source) ? source.toLowerCase() : await sha256Hex(source) })
  return entry.hash
}

async function isAdmin(provided: string | undefined, configured: string | undefined) {
  const value = (provided ?? '').trim().toLowerCase()
  if (!HASH_PATTERN.test(value)) return false
  const expected = await adminKeyHash(configured)
  let diff = 0
  for (let i = 0; i < expected.length; i += 1) diff |= expected.charCodeAt(i) ^ value.charCodeAt(i)
  return diff === 0
}

const envOf = (c: { env?: Env }): Env => c.env ?? ({} as Env)

const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!(await isAdmin(c.req.header('x-admin-key'), envOf(c).ADMIN_KEY_HASH))) {
    return c.json({ error: 'Only the developer passcode can do that.' }, 401)
  }
  await next()
}

/* --------------------------------------------------------- content store */

const NO_STORAGE = 'Server storage is not set up yet. Add a D1 database bound as DB, then redeploy.'

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS site_content (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL, updated_at INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS ai_usage (day TEXT NOT NULL, scope TEXT NOT NULL, count INTEGER NOT NULL, last_at INTEGER NOT NULL, PRIMARY KEY (day, scope))',
  'CREATE TABLE IF NOT EXISTS admin_passkeys (id TEXT PRIMARY KEY, label TEXT NOT NULL, public_key TEXT NOT NULL, sign_count INTEGER NOT NULL, created_at INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS webauthn_challenges (id TEXT PRIMARY KEY, challenge TEXT NOT NULL, expires_at INTEGER NOT NULL)',
]

const schemaJobs = new WeakMap<object, Promise<void>>()

function ensureSchema(db: D1Database) {
  const existing = schemaJobs.get(db)
  if (existing) return existing
  const job = (async () => {
    for (const sql of SCHEMA) await db.prepare(sql).run()
  })()
  schemaJobs.set(db, job)
  job.catch(() => schemaJobs.delete(db))
  return job
}

const today = () => new Date().toISOString().slice(0, 10)

async function usageRow(db: D1Database, scope: string, day: string) {
  const row = await db.prepare('SELECT count, last_at FROM ai_usage WHERE day = ? AND scope = ?').bind(day, scope).first<{ count: number; last_at: number }>()
  return row ?? { count: 0, last_at: 0 }
}

async function bumpUsage(db: D1Database, scope: string, day: string) {
  const now = Date.now()
  await db
    .prepare('INSERT INTO ai_usage (day, scope, count, last_at) VALUES (?, ?, 1, ?) ON CONFLICT(day, scope) DO UPDATE SET count = count + 1, last_at = excluded.last_at')
    .bind(day, scope, now)
    .run()
}

app.get('/api/health', (c) => c.json({ ok: true }))

/** Public read: what every visitor's browser renders. */
app.get('/api/content', async (c) => {
  c.header('cache-control', 'no-store')
  const db = envOf(c).DB
  if (!db) return c.json({ content: null, storage: false })
  try {
    await ensureSchema(db)
    const row = await db.prepare('SELECT json, updated_at FROM site_content WHERE id = 1').first<{ json: string; updated_at: number }>()
    if (!row) return c.json({ content: null, updatedAt: 0, storage: true })
    const content = sanitizeContent(JSON.parse(row.json))
    return c.json({ content, updatedAt: row.updated_at, storage: true })
  } catch {
    return c.json({ content: null, storage: false })
  }
})

/** Developer-only write. Validated with the same sanitizer the browser uses. */
app.put('/api/admin/content', requireAdmin, async (c) => {
  const db = envOf(c).DB
  if (!db) return c.json({ error: NO_STORAGE }, 503)
  const body = await c.req.json<{ content?: unknown }>().catch(() => null)
  const content = sanitizeContent(body?.content)
  if (!content) return c.json({ error: 'That content could not be saved: it is not a valid site document.' }, 400)
  const json = JSON.stringify(content)
  if (json.length > 200_000) return c.json({ error: 'The site content is too large to save.' }, 413)

  const updatedAt = Date.now()
  try {
    await ensureSchema(db)
    await db
      .prepare('INSERT INTO site_content (id, json, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at')
      .bind(json, updatedAt)
      .run()
  } catch {
    return c.json({ error: 'The server could not save the content. Check the DB binding and try again.' }, 503)
  }
  return c.json({ ok: true, updatedAt })
})

/* ------------------------------------------------------------ public API */

// Demo checkout: validates the order and returns a reference. Replace the body
// with a Stripe Checkout session (server-side secret via Sites → Secrets) or
// persist orders to D1 when you connect a database.
app.post('/api/orders', async (c) => {
  const order = await c.req.json<{ email?: unknown; items?: unknown }>().catch(() => null)
  if (typeof order?.email !== 'string' || !emailPattern.test(order.email)) return c.json({ error: 'Enter a valid email address.' }, 400)
  if (!Array.isArray(order.items) || !order.items.length || order.items.length > 100) return c.json({ error: 'Add between 1 and 100 items to your bag.' }, 400)
  if (order.items.some((item) => !item || typeof item.id !== 'string' || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99)) return c.json({ error: 'Check the items in your bag.' }, 400)
  const reference = `HF-${Date.now().toString(36).toUpperCase().slice(-6)}`
  return c.json({ demo: true, reference })
})

app.post('/api/newsletter', async (c) => {
  const body = await c.req.json<{ email?: unknown }>().catch(() => null)
  if (typeof body?.email !== 'string' || !emailPattern.test(body.email)) return c.json({ error: 'Enter a valid email address.' }, 400)
  return c.json({ ok: true, demo: true })
})

/* -------------------------------------------------------------- assistant */

const DAILY_LIMIT_DEFAULT = 25
const COOLDOWN_MS = 8000
const MAX_TOKENS = 6000

const TRUNCATED =
  'The assistant ran out of room before it finished the site content, so nothing was applied. Try a simpler instruction, or a smaller screenshot.'

/** A reply that stops mid-JSON is a truncation, not a formatting mistake. */
function looksCut(text: string) {
  if (!text) return false
  const opens = (text.match(/\{/g) ?? []).length
  const closes = (text.match(/\}/g) ?? []).length
  return opens > closes || !/[}\]]\s*$/.test(text)
}
const DUPLICATE_WINDOW_MS = 30_000

const dailyLimit = (raw: string | undefined) => {
  const value = Number(raw)
  return Number.isFinite(value) && value >= 1 ? Math.min(200, Math.floor(value)) : DAILY_LIMIT_DEFAULT
}

const recentRequests = new Map<string, number>()
let inFlight = 0

const callerScope = async (c: { req: { header: (name: string) => string | undefined } }) => {
  const forwarded = c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local'
  return `caller:${(await sha256Hex(forwarded)).slice(0, 16)}`
}

const usageReport = (limit: number, used: number) => ({
  limit,
  used,
  remaining: Math.max(0, limit - used),
  paused: false,
})

/** Tells the panel whether it may unlock, and how much assistant budget is left. */
app.post('/api/admin/verify', requireAdmin, async (c) => {
  const limit = dailyLimit(envOf(c).AI_DAILY_LIMIT)
  let used = 0
  const db = envOf(c).DB
  if (db) {
    try {
      await ensureSchema(db)
      used = (await usageRow(db, 'global', today())).count
    } catch {
      used = 0
    }
  }
  return c.json({
    ok: true,
    storage: Boolean(db),
    ai: {
      ...usageReport(limit, used),
      configured: Boolean(envOf(c).OPENAI_API_KEY),
      paused: envOf(c).AI_PAUSED === '1',
    },
  })
})

/**
 * The developer panel's assistant. It edits the site CONTENT (copy, products,
 * prices, rail, palette) by returning a full replacement document.
 *
 * Credits are protected on the server, not in the browser: the caller must send
 * the developer key, every request is counted in D1 against a hard daily cap
 * with a short cooldown, the reply is token-capped, and AI_PAUSED stops it
 * entirely. The model key never leaves the Worker.
 */
app.post('/api/admin/assistant', requireAdmin, async (c) => {
  const env = envOf(c)
  const db = env.DB
  if (!db) return c.json({ error: `AI ${NO_STORAGE} The budget check needs the database.` }, 503)
  if (env.AI_PAUSED === '1') return c.json({ error: 'The assistant is paused for this site.' }, 403)

  const key = env.OPENAI_API_KEY
  if (!key) {
    return c.json(
      { error: 'AI is not configured. Add OPENAI_API_KEY as a project secret, redeploy, then try again.' },
      503,
    )
  }

  // ChatGPT by default: the OpenAI chat completions API.
  const model = env.OPENAI_MODEL?.trim() || 'gpt-4o-mini'
  const baseUrl = (env.OPENAI_BASE_URL?.trim() || 'https://api.openai.com/v1').replace(/\/+$/, '')
  let providerHost = ''
  try {
    providerHost = new URL(baseUrl).host
  } catch {
    return c.json(
      { error: `OPENAI_BASE_URL is not a usable URL (${baseUrl}). Set it to an API base such as https://api.openai.com/v1.` },
      500,
    )
  }
  const officialOpenAI = /(^|\.)openai\.com$/i.test(providerHost)
  // Reasoning models reject temperature and renamed the response token cap.
  const reasoningModel = /^(o\d|gpt-5)/i.test(model)

  const payload = await c.req.json<{ instruction?: unknown; content?: unknown; image?: unknown }>().catch(() => null)
  const instruction = typeof payload?.instruction === 'string' ? payload.instruction.trim().slice(0, 2000) : ''
  const content = payload?.content
  const image = typeof payload?.image === 'string' ? payload.image : ''
  if (!instruction && !image) return c.json({ error: 'Write an instruction or attach a screenshot.' }, 400)
  if (instruction && instruction.length < 3) return c.json({ error: 'Write an instruction between 3 and 2000 characters.' }, 400)
  if (image) {
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image)) return c.json({ error: 'Attach the screenshot as a PNG, JPEG or WebP image.' }, 400)
    if (image.length > 3_800_000) return c.json({ error: 'That screenshot is too large. Try a smaller one.' }, 413)
  }
  if (!content || typeof content !== 'object' || Array.isArray(content)) return c.json({ error: 'Send the current site content with the instruction.' }, 400)

  const serialized = JSON.stringify(content)
  if (serialized.length > 120_000) return c.json({ error: 'The site content is too large for the assistant.' }, 413)

  // Same-origin guard: browsers send Sec-Fetch-Site; fall back to Origin.
  const fetchSite = c.req.header('sec-fetch-site')
  const origin = c.req.header('origin')
  if (fetchSite) {
    if (fetchSite !== 'same-origin' && fetchSite !== 'none') return c.json({ error: 'Requests must come from the site itself.' }, 403)
  } else if (origin) {
    try {
      const originHost = new URL(origin).host
      if (originHost !== new URL(c.req.url).host && originHost !== c.req.header('host')) return c.json({ error: 'Requests must come from the site itself.' }, 403)
    } catch {
      return c.json({ error: 'Requests must come from the site itself.' }, 403)
    }
  }

  const limit = dailyLimit(env.AI_DAILY_LIMIT)
  const day = today()
  const scope = await callerScope(c)
  const callerAllowance = Math.max(3, Math.ceil(limit / 2))
  let used = 0

  try {
    await ensureSchema(db)
    const [global, caller] = await Promise.all([usageRow(db, 'global', day), usageRow(db, scope, day)])
    used = global.count
    if (global.count >= limit) {
      return c.json({ error: `The assistant has used its ${limit} requests for today. It resets at midnight UTC.`, limit, used, remaining: 0 }, 429)
    }
    if (caller.count >= callerAllowance) {
      return c.json({ error: `This device has used its ${callerAllowance} assistant requests for today.`, limit, used, remaining: Math.max(0, limit - used) }, 429)
    }
    if (Date.now() - caller.last_at < COOLDOWN_MS) {
      return c.json({ error: 'Wait a few seconds between assistant requests.', limit, used, remaining: Math.max(0, limit - used) }, 429)
    }
    // Count the attempt before spending credits so parallel calls cannot overrun.
    await bumpUsage(db, 'global', day)
    await bumpUsage(db, scope, day)
    used = global.count + 1
  } catch {
    return c.json({ error: 'The assistant budget could not be checked, so nothing was sent. Try again shortly.' }, 503)
  }

  const fingerprint = `${instruction}:${serialized.length}:${image.length}`
  const lastSeen = recentRequests.get(fingerprint)
  if (lastSeen && Date.now() - lastSeen < DUPLICATE_WINDOW_MS) {
    return c.json({ error: 'That exact instruction was just sent. Change it before trying again.', limit, used, remaining: Math.max(0, limit - used) }, 429)
  }
  recentRequests.set(fingerprint, Date.now())
  if (recentRequests.size > 50) recentRequests.clear()

  if (inFlight >= 2) return c.json({ error: 'The assistant is already working on another request.', limit, used, remaining: Math.max(0, limit - used) }, 429)
  inFlight += 1

  const system = [
    'You are the developer assistant for the Hell Fit clothing store website.',
    'You edit the site content and reply with JSON only.',
    'Only these top-level keys exist: brand, shipping, theme, home, footer, about, products, railItems. Never invent keys or sections.',
    'Reply with only the parts you change. Omit every section you are not changing; omitted parts stay exactly as they are.',
    'products is an array of {slug,name,price,short,description,category,image,details,materials,badge?,featured?,options?}.',
    'category is one of hoodies, tees, outerwear, bottoms, accessories, tailoring. price and shipping.freeAt are numbers in USD.',
    'For products return only the pieces you change, as {slug,name,price} with the existing slug; the site keeps every other product and every field you leave out.',
    'railItems is exactly 8 entries of {k,name,price,slug,blurb}; only change name and price unless asked otherwise.',
    'theme colours are 6-digit hex. Keep copy short, confident and appropriate for dark streetwear.',
    'If a screenshot of a clothing store is attached, recreate only what you can see: its palette, section copy, product names and prices. Never invent sections or images.',
    'Keep replies compact: no prose, no markdown, no unchanged fields, no long descriptions unless asked.',
    'Reply with JSON only: {"summary": "<one sentence describing the change>", "content": {<only the changed keys>}}.',
  ].join(' ')

  let response: Response
  try {
    response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        ...(reasoningModel ? {} : { temperature: 0.2 }),
        [reasoningModel ? 'max_completion_tokens' : 'max_tokens']: MAX_TOKENS,
        ...(officialOpenAI ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          { role: 'system', content: system },
          {
            role: 'user',
            content: image
              ? [
                  { type: 'text', text: JSON.stringify({ instruction: instruction || 'Recreate the attached screenshot as this store.', content }) },
                  { type: 'image_url', image_url: { url: image, detail: 'high' } },
                ]
              : JSON.stringify({ instruction, content }),
          },
        ],
      }),
    })
  } catch {
    return c.json({ error: 'Could not reach the assistant service. Try again in a moment.' }, 502)
  } finally {
    inFlight = Math.max(0, inFlight - 1)
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      return c.json({ error: `ChatGPT rejected the API key (${response.status}). Check OPENAI_API_KEY, then redeploy.` }, 502)
    }
    if (response.status === 429) {
      return c.json({ error: 'ChatGPT is rate-limiting this key or the key is out of credits. Check the OpenAI usage page, then try again.' }, 502)
    }
    if (response.status === 404) {
      return c.json({ error: `The AI endpoint was not found at ${baseUrl}. Check OPENAI_BASE_URL.` }, 502)
    }
    return c.json({ error: `ChatGPT is unavailable right now (${response.status}). Try again in a moment.` }, 502)
  }

  const data = (await response.json().catch(() => null)) as {
    choices?: { finish_reason?: string; message?: { content?: unknown } }[]
  } | null
  const choice = data?.choices?.[0]
  const raw = choice?.message?.content

  // The model stops at max_tokens: say so plainly instead of failing on JSON.
  if (choice?.finish_reason === 'length') return c.json({ error: TRUNCATED, code: 'truncated' }, 422)
  if (typeof raw !== 'string' || !raw.trim()) return c.json({ error: 'The assistant returned an empty reply. Try again.' }, 502)

  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/, '')
    .trim()

  let parsed: { summary?: unknown; content?: unknown }
  try {
    parsed = JSON.parse(cleaned) as { summary?: unknown; content?: unknown }
  } catch {
    if (looksCut(cleaned)) return c.json({ error: TRUNCATED, code: 'truncated' }, 422)
    return c.json({ error: 'The assistant replied in an unreadable format. Try rephrasing the instruction.' }, 502)
  }

  const partial = parsed?.content
  if (!partial || typeof partial !== 'object' || Array.isArray(partial)) {
    return c.json({ error: 'The assistant did not return usable site content.' }, 502)
  }

  const base = sanitizeContent(content) ?? defaultContent
  const next = sanitizeContent(mergeContent(base, partial as Record<string, unknown>))
  if (!next) return c.json({ error: 'The assistant did not return usable site content.' }, 502)

  const summary = typeof parsed.summary === 'string' ? parsed.summary.slice(0, 400) : 'Updated the site content.'
  return c.json({ summary, content: next, ...usageReport(limit, used) })
})

/* ------------------------------------------------------------ partial merge */

const OBJECT_SECTIONS = ['brand', 'shipping', 'theme', 'home', 'footer', 'about'] as const

/**
 * The assistant may return only the keys it changed. Everything it omits is
 * kept from the current site, so a screenshot edit does not have to echo the
 * entire catalogue (which is what used to run into the reply limit).
 */
function mergeContent(base: SiteContent, patch: Record<string, unknown>): SiteContent {
  const merged: SiteContent = {
    ...base,
    brand: { ...base.brand },
    shipping: { ...base.shipping },
    theme: { ...base.theme },
    home: { ...base.home },
    footer: { ...base.footer },
    about: { ...base.about },
  }
  const target = merged as unknown as Record<string, unknown>

  for (const key of OBJECT_SECTIONS) {
    const section = patch[key]
    if (section && typeof section === 'object' && !Array.isArray(section)) {
      target[key] = { ...(merged[key] as object), ...(section as object) }
    }
  }

  if (Array.isArray(patch.products)) {
    const bySlug = new Map(base.products.map((product) => [product.slug, product]))
    const changed = new Map<string, Record<string, unknown>>()
    const added: SiteContent['products'] = []

    for (const entry of patch.products) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
      const product = entry as Record<string, unknown>
      if (typeof product.slug === 'string' && bySlug.has(product.slug)) changed.set(product.slug, product)
      else added.push(product as unknown as SiteContent['products'][number])
    }

    // Only the pieces the assistant touched change; the rest of the rack stays.
    merged.products = [...base.products.map((product) => ({ ...product, ...(changed.get(product.slug) ?? {}) })), ...added]
  }

  if (Array.isArray(patch.railItems)) {
    merged.railItems = base.railItems.map((item, index) => {
      const entry = (patch.railItems as unknown[])[index]
      return entry && typeof entry === 'object' && !Array.isArray(entry) ? { ...item, ...(entry as object) } : item
    })
  }

  return merged
}

/* ------------------------------------------------------- fingerprint login */

const MAX_PASSKEYS = 5
const CHALLENGE_TTL = 5 * 60_000

const randomToken = () => toBase64Url(crypto.getRandomValues(new Uint8Array(18)))
const randomChallenge = () => toBase64Url(crypto.getRandomValues(new Uint8Array(32)))

async function storeChallenge(db: D1Database, id: string, challenge: string) {
  await db.prepare('DELETE FROM webauthn_challenges WHERE expires_at < ?').bind(Date.now()).run()
  await db.prepare('INSERT INTO webauthn_challenges (id, challenge, expires_at) VALUES (?, ?, ?)').bind(id, challenge, Date.now() + CHALLENGE_TTL).run()
}

/** Challenges are single use. */
async function takeChallenge(db: D1Database, id: string) {
  const row = await db.prepare('SELECT challenge, expires_at FROM webauthn_challenges WHERE id = ?').bind(id).first<{ challenge: string; expires_at: number }>()
  if (!row) return null
  await db.prepare('DELETE FROM webauthn_challenges WHERE id = ?').bind(id).run()
  return row.expires_at > Date.now() ? row.challenge : null
}

/**
 * The public origin the browser is on. The dev proxy rewrites the request URL
 * to an internal address, so the browser's Origin header is the reliable one.
 */
function requestOrigin(c: { req: { header: (name: string) => string | undefined; url: string } }) {
  const origin = c.req.header('origin')
  if (origin) {
    try {
      return new URL(origin).origin
    } catch {
      /* fall through to the request URL */
    }
  }
  return new URL(c.req.url).origin
}

async function readClientData(encoded: unknown, expectedType: string, challenge: string, expectedOrigin: string) {
  if (typeof encoded !== 'string') return null
  const bytes = fromBase64Url(encoded)
  let parsed: { type?: string; challenge?: string; origin?: string }
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes)) as { type?: string; challenge?: string; origin?: string }
  } catch {
    return null
  }
  if (parsed.type !== expectedType || parsed.challenge !== challenge) return null
  let origin: URL
  try {
    origin = new URL(parsed.origin ?? '')
  } catch {
    return null
  }
  if (origin.origin !== expectedOrigin) return null
  return { hostname: origin.hostname, hash: await sha256Bytes(bytes) }
}

app.use('/api/passkeys/*', bodyLimit({ maxSize: 64 * 1024, onError: tooLarge }))

/** Public: does this site have a fingerprint saved? */
app.get('/api/passkeys/status', async (c) => {
  const db = envOf(c).DB
  if (!db) return c.json({ available: false })
  try {
    await ensureSchema(db)
    const row = await db.prepare('SELECT COUNT(*) AS count FROM admin_passkeys').first<{ count: number }>()
    return c.json({ available: (row?.count ?? 0) > 0 })
  } catch {
    return c.json({ available: false })
  }
})

app.post('/api/admin/passkeys/options', requireAdmin, async (c) => {
  const db = envOf(c).DB
  if (!db) return c.json({ error: NO_STORAGE }, 503)
  try {
    await ensureSchema(db)
    const existing = await db.prepare('SELECT COUNT(*) AS count FROM admin_passkeys').first<{ count: number }>()
    if ((existing?.count ?? 0) >= MAX_PASSKEYS) return c.json({ error: `You can save up to ${MAX_PASSKEYS} fingerprints. Remove one first.` }, 409)
    const challengeId = randomToken()
    const challenge = randomChallenge()
    await storeChallenge(db, challengeId, challenge)
    const hostname = new URL(requestOrigin(c)).hostname
    return c.json({
      challengeId,
      challenge,
      rpId: hostname,
      rpName: 'Hell Fit',
      userId: toBase64Url(new TextEncoder().encode('hell-fit-developer')),
      userName: 'developer',
      userDisplayName: 'Hell Fit developer',
    })
  } catch {
    return c.json({ error: 'Could not start fingerprint setup.' }, 503)
  }
})

app.post('/api/admin/passkeys/register', requireAdmin, async (c) => {
  const db = envOf(c).DB
  if (!db) return c.json({ error: NO_STORAGE }, 503)
  const body = await c.req.json<{ challengeId?: string; attestationObject?: string; clientDataJSON?: string; label?: string }>().catch(() => null)
  if (!body?.challengeId || !body.attestationObject || !body.clientDataJSON) return c.json({ error: 'The fingerprint response was incomplete.' }, 400)

  try {
    await ensureSchema(db)
    const challenge = await takeChallenge(db, body.challengeId)
    if (!challenge) return c.json({ error: 'The fingerprint setup expired. Try again.' }, 400)
    const clientData = await readClientData(body.clientDataJSON, 'webauthn.create', challenge, requestOrigin(c))
    if (!clientData) return c.json({ error: 'The fingerprint setup could not be verified for this site.' }, 400)

    const attestation = parseAttestationObject(fromBase64Url(body.attestationObject))
    if (!attestation?.credentialId || attestation.publicKey == null) return c.json({ error: 'This device did not return a usable key.' }, 400)
    if (!(attestation.flags & 0x01) || !(attestation.flags & 0x04)) return c.json({ error: 'Your device did not confirm the fingerprint.' }, 400)
    if (!bytesEqual(attestation.rpIdHash, await sha256Bytes(new TextEncoder().encode(clientData.hostname)))) return c.json({ error: 'The fingerprint belongs to another site.' }, 400)

    const jwk = coseToJwk(attestation.publicKey)
    if (!jwk) return c.json({ error: 'Only ES256 fingerprints are supported.' }, 400)

    const id = toBase64Url(attestation.credentialId)
    const label = typeof body.label === 'string' && body.label.trim() ? body.label.trim().slice(0, 60) : 'Fingerprint / Face ID'
    await db
      .prepare('INSERT OR REPLACE INTO admin_passkeys (id, label, public_key, sign_count, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(id, label, JSON.stringify(jwk), attestation.signCount, Date.now())
      .run()
    return c.json({ ok: true, id, label })
  } catch {
    return c.json({ error: 'Could not save the fingerprint.' }, 503)
  }
})

app.get('/api/admin/passkeys', requireAdmin, async (c) => {
  const db = envOf(c).DB
  if (!db) return c.json({ passkeys: [] })
  try {
    await ensureSchema(db)
    const { results } = await db.prepare('SELECT id, label, created_at FROM admin_passkeys ORDER BY created_at').all<{ id: string; label: string; created_at: number }>()
    return c.json({ passkeys: (results ?? []).map((row) => ({ id: row.id, label: row.label, createdAt: row.created_at })) })
  } catch {
    return c.json({ passkeys: [] })
  }
})

app.post('/api/admin/passkeys/remove', requireAdmin, async (c) => {
  const db = envOf(c).DB
  if (!db) return c.json({ error: NO_STORAGE }, 503)
  const body = await c.req.json<{ id?: unknown }>().catch(() => null)
  if (typeof body?.id !== 'string' || !body.id) return c.json({ error: 'Which fingerprint should be removed?' }, 400)
  await ensureSchema(db)
  await db.prepare('DELETE FROM admin_passkeys WHERE id = ?').bind(body.id).run()
  return c.json({ ok: true })
})

app.post('/api/passkeys/options', async (c) => {
  const db = envOf(c).DB
  if (!db) return c.json({ error: 'Fingerprint unlock is not set up on this site.' }, 503)
  try {
    await ensureSchema(db)
    const { results } = await db.prepare('SELECT id FROM admin_passkeys ORDER BY created_at').all<{ id: string }>()
    if (!results?.length) return c.json({ error: 'No fingerprint is saved yet.' }, 404)
    const challengeId = randomToken()
    const challenge = randomChallenge()
    await storeChallenge(db, challengeId, challenge)
    return c.json({
      challengeId,
      challenge,
      rpId: new URL(requestOrigin(c)).hostname,
      allowCredentials: results.map((row) => ({ id: row.id, type: 'public-key' })),
    })
  } catch {
    return c.json({ error: 'Could not start the fingerprint check.' }, 503)
  }
})

/** Verifies the assertion, then hands the panel its admin key for this session. */
app.post('/api/passkeys/login', async (c) => {
  const db = envOf(c).DB
  if (!db) return c.json({ error: 'Fingerprint unlock is not set up on this site.' }, 503)
  const body = await c.req.json<{ challengeId?: string; credentialId?: string; authenticatorData?: string; clientDataJSON?: string; signature?: string }>().catch(() => null)
  if (!body?.challengeId || !body.credentialId || !body.authenticatorData || !body.clientDataJSON || !body.signature) {
    return c.json({ error: 'The fingerprint response was incomplete.' }, 400)
  }

  try {
    await ensureSchema(db)
    const challenge = await takeChallenge(db, body.challengeId)
    if (!challenge) return c.json({ error: 'The fingerprint request expired. Try again.' }, 400)
    const row = await db
      .prepare('SELECT id, public_key, sign_count FROM admin_passkeys WHERE id = ?')
      .bind(body.credentialId)
      .first<{ id: string; public_key: string; sign_count: number }>()
    if (!row) return c.json({ error: 'That fingerprint is not saved for this site.' }, 401)

    const clientData = await readClientData(body.clientDataJSON, 'webauthn.get', challenge, requestOrigin(c))
    if (!clientData) return c.json({ error: 'The fingerprint could not be verified for this site.' }, 400)

    const authenticatorBytes = fromBase64Url(body.authenticatorData)
    const authenticator = parseAuthenticatorData(authenticatorBytes)
    if (!authenticator) return c.json({ error: 'The fingerprint response was unreadable.' }, 400)
    if (!bytesEqual(authenticator.rpIdHash, await sha256Bytes(new TextEncoder().encode(clientData.hostname)))) return c.json({ error: 'That fingerprint belongs to another site.' }, 400)
    if (!(authenticator.flags & 0x01) || !(authenticator.flags & 0x04)) return c.json({ error: 'Confirm the fingerprint on your device.' }, 400)

    let jwk: JsonWebKey
    try {
      jwk = JSON.parse(row.public_key) as JsonWebKey
    } catch {
      return c.json({ error: 'The saved fingerprint is damaged. Remove it and add it again.' }, 500)
    }
    const valid = await verifyEs256(jwk, concatBytes(authenticatorBytes, clientData.hash), fromBase64Url(body.signature))
    if (!valid) return c.json({ error: 'That fingerprint could not be verified.' }, 401)
    if (row.sign_count > 0 && authenticator.signCount > 0 && authenticator.signCount <= row.sign_count) {
      return c.json({ error: 'That fingerprint was used out of order. Try again.' }, 401)
    }
    await db.prepare('UPDATE admin_passkeys SET sign_count = ? WHERE id = ?').bind(Math.max(authenticator.signCount, row.sign_count), row.id).run()
    return c.json({ ok: true, key: await adminKeyHash(envOf(c).ADMIN_KEY_HASH) })
  } catch {
    return c.json({ error: 'The fingerprint could not be checked. Try again.' }, 503)
  }
})

app.all('/api/*', (c) => c.json({ error: 'Not found.' }, 404))

app.all('*', (c) => envOf(c).ASSETS.fetch(c.req.raw))

export default app
