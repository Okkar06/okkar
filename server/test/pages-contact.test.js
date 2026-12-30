const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { contactSchema } = require('../src/validation/contactSchema')

const load = () =>
  import(pathToFileURL(path.join(__dirname, '..', '..', 'client', 'functions', 'api', 'contacts.js')).href)

const settings = { RESEND_API_KEY: 'test-key', CONTACT_EMAIL: 'owner@example.com' }
const visitor = { name: 'Ada', email: 'Ada@Example.com', message: '<b>Hello</b> there', website: '' }

/** Calls the function the way Pages does. Resend is always a mock. */
async function send(body, { env = settings, method = 'POST', type = 'application/json', raw = false } = {}) {
  const { onRequest } = await load()
  const request = new Request('https://okkar.pages.dev/api/contacts', {
    method,
    headers: { 'Content-Type': type },
    body: method === 'POST' ? (raw ? body : JSON.stringify(body)) : undefined,
  })
  const response = await onRequest({ request, env })
  return { status: response.status, headers: response.headers, body: await response.json() }
}

const mockResend = (t, status = 200) =>
  t.mock.method(globalThis, 'fetch', async () => new Response('{}', { status }))

test('Pages: emails the owner in plain text, with replies going to the visitor', async (t) => {
  const resend = mockResend(t)
  const { status, body } = await send(visitor)
  assert.equal(status, 201)
  assert.equal(body.success, true)

  const [url, init] = resend.mock.calls[0].arguments
  const email = JSON.parse(init.body)
  assert.equal(url, 'https://api.resend.com/emails')
  assert.equal(init.headers.Authorization, 'Bearer test-key')
  assert.deepEqual(email.to, ['owner@example.com'])
  assert.equal(email.reply_to, 'ada@example.com')
  assert.match(email.text, /<b>Hello<\/b> there/)
  assert.equal(email.html, undefined)
})

test('Pages: an email that was not sent is never reported as sent, nor logged with visitor details', async (t) => {
  const log = t.mock.method(console, 'error', () => {})
  const resend = mockResend(t, 500)
  assert.equal((await send(visitor)).status, 503)

  resend.mock.mockImplementation(async () => {
    throw new TypeError('fetch failed')
  })
  assert.equal((await send(visitor)).status, 503)
  assert.equal(resend.mock.callCount(), 2)

  for (const env of [{}, { RESEND_API_KEY: 'x' }, { CONTACT_EMAIL: 'x@example.com' }]) {
    assert.equal((await send(visitor, { env })).status, 503)
  }
  assert.equal(resend.mock.callCount(), 2)
  for (const call of log.mock.calls) assert.doesNotMatch(call.arguments.join(' '), /Ada|ada@|Hello|test-key/)
})

test('Pages: a bot that fills the hidden field sees a success, and nothing is sent', async (t) => {
  const resend = mockResend(t)
  const { status, body } = await send({ ...visitor, website: 'spam' })
  assert.equal(status, 201)
  assert.equal(body.success, true)
  assert.equal(resend.mock.callCount(), 0)
})

test('Pages: accepts and refuses the same payloads as the Express server', async (t) => {
  const resend = mockResend(t)
  const cases = [
    visitor,
    { name: 'Ada', email: 'ada@example.com', message: 'No hidden field' },
    { ...visitor, message: 'Line one\nLine two' },
    { ...visitor, name: 'a'.repeat(100), message: 'm'.repeat(1000) },
    {},
    [],
    null,
    'text',
    { ...visitor, isAdmin: true },
    { ...visitor, name: 'A' },
    { ...visitor, name: 'a'.repeat(101) },
    { ...visitor, name: 42 },
    { ...visitor, name: 'Ada\r\nBcc: x@example.com' },
    { ...visitor, email: 'nope' },
    { ...visitor, email: ['ada@example.com'] },
    { ...visitor, message: 'short' },
    { ...visitor, message: 'm'.repeat(1001) },
    { ...visitor, message: 'A null \u0000 byte inside' },
    { ...visitor, website: 5 },
    { ...visitor, website: 'x'.repeat(201) },
  ]
  for (const payload of cases) {
    const expected = contactSchema.safeParse(payload).success ? 201 : 400
    assert.equal((await send(payload)).status, expected, JSON.stringify(payload)?.slice(0, 80))
  }
  assert.equal(resend.mock.callCount(), 4)

  const { body } = await send({ ...visitor, email: 'nope' })
  assert.deepEqual(Object.keys(body.error.fields), ['email'])
})

test('Pages: refuses wrong methods, non-JSON and oversized bodies', async (t) => {
  const resend = mockResend(t)
  const wrongMethod = await send(null, { method: 'OPTIONS' })
  assert.equal(wrongMethod.status, 405)
  assert.equal(wrongMethod.headers.get('allow'), 'POST')
  assert.equal(wrongMethod.headers.get('access-control-allow-origin'), null)
  assert.equal((await send(visitor, { type: 'text/plain' })).status, 415)
  assert.equal((await send('{nope', { raw: true })).body.error.code, 'invalid_json')
  assert.equal((await send({ ...visitor, message: 'm'.repeat(11_000) })).status, 413)
  assert.equal(resend.mock.callCount(), 0)
})
