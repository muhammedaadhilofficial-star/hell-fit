import { expect, test } from 'bun:test'
import app from '../src/worker/index'
import { DEFAULT_PASSCODE_HASH } from '../src/app/admin/auth'
import { defaultContent } from '../src/app/admin/content-model'

const routes = ['/api/orders', '/api/newsletter']

test('malformed public form input is rejected with JSON rather than a server error', async () => {
  for (const route of routes) {
    for (const body of ['null', '[]', '{}', '{', '{"email": {}}']) {
      const response = await app.request(`https://example.test${route}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      })
      expect(response.status).toBeGreaterThanOrEqual(400)
      expect(response.status).toBeLessThan(500)
      expect((await response.json()).error).toBeString()
    }
  }
})

test('oversized requests and unknown API routes never fall through to HTML', async () => {
  const oversized = await app.request(`https://example.test${routes[0]}`, {
    method: 'POST',
    body: 'x'.repeat(20_000),
  })
  expect(oversized.status).toBe(413)
  const missing = await app.request('https://example.test/api/missing')
  expect(missing.status).toBe(404)
  expect((await missing.json()).error).toBeString()
})

/** The handful of statements the Worker runs, backed by plain maps. */
function fakeDb() {
  const content = new Map<string, { json: string; updated_at: number }>()
  const usage = new Map<string, { count: number; last_at: number }>()
  const prepare = (sql: string) => {
    let args: unknown[] = []
    const statement = {
      bind(...values: unknown[]) {
        args = values
        return statement
      },
      async run() {
        if (sql.startsWith('INSERT INTO site_content')) {
          content.set('row', { json: String(args[0]), updated_at: Number(args[1]) })
        } else if (sql.startsWith('INSERT INTO ai_usage')) {
          const key = `${args[0]}|${args[1]}`
          const current = usage.get(key) ?? { count: 0, last_at: 0 }
          usage.set(key, { count: current.count + 1, last_at: Number(args[2]) })
        }
        return { success: true }
      },
      async first() {
        if (sql.startsWith('SELECT json')) return content.get('row') ?? null
        if (sql.startsWith('SELECT count')) return usage.get(`${args[0]}|${args[1]}`) ?? null
        return null
      },
    }
    return statement
  }
  return { db: { prepare }, usage }
}

const adminHeaders = { 'content-type': 'application/json', 'x-admin-key': DEFAULT_PASSCODE_HASH }

test('admin endpoints refuse callers without the developer key', async () => {
  const calls: [string, RequestInit][] = [
    ['/api/admin/verify', { method: 'POST', headers: { 'content-type': 'application/json' } }],
    ['/api/admin/content', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ content: defaultContent }) }],
    [
      '/api/admin/assistant',
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ instruction: 'Change the hero', content: defaultContent }) },
    ],
  ]
  for (const [path, init] of calls) {
    const response = await app.request(`https://example.test${path}`, init)
    expect(response.status).toBe(401)
  }
  const wrong = await app.request('https://example.test/api/admin/content', {
    method: 'PUT',
    headers: { 'content-type': 'application/json', 'x-admin-key': 'a'.repeat(64) },
    body: JSON.stringify({ content: defaultContent }),
  })
  expect(wrong.status).toBe(401)
})

test('content saved by the developer is what a fresh visitor is served', async () => {
  const { db } = fakeDb()
  const env = { DB: db } as never
  const save = await app.request(
    'https://example.test/api/admin/content',
    {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({ content: { ...defaultContent, home: { ...defaultContent.home, titleTop: 'Cut for', titleBottom: 'the cold' } } }),
    },
    env,
  )
  expect(save.status).toBe(200)

  const read = await app.request('https://example.test/api/content', {}, env)
  const body = (await read.json()) as { content: { home: { titleTop: string } } | null; storage: boolean }
  expect(body.storage).toBe(true)
  expect(body.content?.home.titleTop).toBe('Cut for')
})

test('the assistant needs an instruction or a real screenshot', async () => {
  const { db } = fakeDb()
  const env = { DB: db, OPENAI_API_KEY: 'test-key' } as never
  const empty = await app.request(
    'https://example.test/api/admin/assistant',
    { method: 'POST', headers: adminHeaders, body: JSON.stringify({ instruction: '', content: defaultContent }) },
    env,
  )
  expect(empty.status).toBe(400)

  const notAnImage = await app.request(
    'https://example.test/api/admin/assistant',
    { method: 'POST', headers: adminHeaders, body: JSON.stringify({ instruction: '', content: defaultContent, image: 'data:text/plain;base64,aGk=' }) },
    env,
  )
  expect(notAnImage.status).toBe(400)
})

test('a reply cut off at the token limit is reported as truncated', async () => {
  const original = globalThis.fetch
  const { db } = fakeDb()
  let calledUrl = ''
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    calledUrl = String(input)
    return new Response(
      JSON.stringify({ choices: [{ finish_reason: 'length', message: { content: '{"summary":"Half done","content":{"theme":{"accent":"#123456"}' } }] }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )
  }) as typeof fetch
  try {
    const response = await app.request(
      'https://example.test/api/admin/assistant',
      { method: 'POST', headers: adminHeaders, body: JSON.stringify({ instruction: 'Make the shop feel warmer', content: defaultContent }) },
      { DB: db, OPENAI_API_KEY: 'test-key' } as never,
    )
    expect(response.status).toBe(422)
    const body = (await response.json()) as { code?: string; error?: string }
    expect(body.code).toBe('truncated')
    expect(body.error).toContain('ran out of room')
    expect(calledUrl).toBe('https://api.openai.com/v1/chat/completions')
  } finally {
    globalThis.fetch = original
  }
})

test('a partial reply keeps every section the assistant left out', async () => {
  const original = globalThis.fetch
  const { db } = fakeDb()
  let calledUrl = ''
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    calledUrl = String(input)
    return new Response(
      JSON.stringify({
        choices: [
          {
            finish_reason: 'stop',
            message: {
              content: JSON.stringify({
                summary: 'Warmer palette, hoodie cheaper',
                content: { theme: { accent: '#123456' }, products: [{ slug: 'ashes-hoodie', price: 111 }] },
              }),
            },
          },
        ],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )
  }) as typeof fetch
  try {
    const response = await app.request(
      'https://example.test/api/admin/assistant',
      { method: 'POST', headers: adminHeaders, body: JSON.stringify({ instruction: 'Recolour the shop and drop the hoodie price', content: defaultContent }) },
      { DB: db, OPENAI_API_KEY: 'test-key', OPENAI_BASE_URL: 'https://gateway.example/v1/' } as never,
    )
    expect(response.status).toBe(200)
    expect(calledUrl).toBe('https://gateway.example/v1/chat/completions')
    const body = (await response.json()) as { content: typeof defaultContent }
    expect(body.content.theme.accent).toBe('#123456')
    expect(body.content.brand.name).toBe(defaultContent.brand.name)
    expect(body.content.products).toHaveLength(defaultContent.products.length)
    const hoodie = body.content.products.find((product) => product.slug === 'ashes-hoodie')
    expect(hoodie?.price).toBe(111)
    expect(hoodie?.description).toBe(defaultContent.products.find((product) => product.slug === 'ashes-hoodie')?.description)
  } finally {
    globalThis.fetch = original
  }
})

test('the assistant refuses to run once the daily budget is spent', async () => {
  const { db, usage } = fakeDb()
  const day = new Date().toISOString().slice(0, 10)
  usage.set(`${day}|global`, { count: 25, last_at: 0 })
  const response = await app.request(
    'https://example.test/api/admin/assistant',
    { method: 'POST', headers: adminHeaders, body: JSON.stringify({ instruction: 'Make the hoodie cheaper', content: defaultContent }) },
    { DB: db, OPENAI_API_KEY: 'test-key' } as never,
  )
  expect(response.status).toBe(429)
  expect((await response.json()).remaining).toBe(0)
})
