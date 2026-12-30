process.env.NODE_ENV = 'test'
process.env.CONTACT_RATE_LIMIT_MAX = '500'
process.env.RESEND_API_KEY = 'test-key'
process.env.CONTACT_EMAIL = 'owner@example.com'

const test = require('node:test')
const assert = require('node:assert/strict')
const env = require('../src/config/env')
const contactService = require('../src/services/contactService')
const notificationService = require('../src/services/notificationService')
const { startServer, post, validPayload } = require('./helpers/server')

const visitor = { name: 'Ada', email: 'ada@example.com', message: '<b>Hello</b> there' }

test('emails the owner in plain text, with replies going to the visitor', async (t) => {
  const send = t.mock.method(globalThis, 'fetch', async () => new Response('{}', { status: 200 }))

  assert.equal(await notificationService.notifyNewContact(visitor), true)

  const [url, init] = send.mock.calls[0].arguments
  const body = JSON.parse(init.body)
  assert.equal(url, 'https://api.resend.com/emails')
  assert.equal(init.headers.Authorization, 'Bearer test-key')
  assert.deepEqual(body.to, ['owner@example.com'])
  assert.equal(body.reply_to, 'ada@example.com')
  assert.match(body.text, /<b>Hello<\/b> there/)
  assert.equal(body.html, undefined)
})

test('a failing email never throws, and logs no visitor details', async (t) => {
  const log = t.mock.method(console, 'error', () => {})
  const send = t.mock.method(globalThis, 'fetch', async () => new Response('{}', { status: 500 }))
  assert.equal(await notificationService.notifyNewContact(visitor), false)

  send.mock.mockImplementation(async () => {
    throw new TypeError('fetch failed')
  })
  assert.equal(await notificationService.notifyNewContact(visitor), false)

  assert.equal(log.mock.callCount(), 2)
  for (const call of log.mock.calls) assert.doesNotMatch(call.arguments.join(' '), /Ada|ada@|Hello|test-key/)
})

test('sends nothing until it is configured', async (t) => {
  const send = t.mock.method(globalThis, 'fetch', async () => new Response('{}'))
  t.mock.property(env, 'notifications', { apiKey: '', to: '', from: '' })
  assert.equal(await notificationService.notifyNewContact(visitor), false)
  assert.equal(send.mock.callCount(), 0)
})

test('a stored message is announced once; a bot or a failed save is not', async (t) => {
  const notify = t.mock.method(notificationService, 'notifyNewContact', async () => true)
  const create = t.mock.method(contactService, 'createContact', async () => ({ id: 1, createdAt: new Date() }))
  const { url, close } = startServer()
  t.after(close)

  assert.equal((await post(`${url}/api/contacts`, { ...validPayload(), website: 'spam' })).status, 201)
  assert.equal(notify.mock.callCount(), 0)

  assert.equal((await post(`${url}/api/contacts`, validPayload())).status, 201)
  assert.equal(notify.mock.callCount(), 1)

  t.mock.method(console, 'error', () => {})
  create.mock.mockImplementation(async () => {
    throw new Error('db down')
  })
  await post(`${url}/api/contacts`, validPayload())
  assert.equal(notify.mock.callCount(), 1)
})

test('half a configuration is called out at startup', () => {
  const base = { NODE_ENV: 'test' }
  assert.match(env.validateEnv({ ...base, RESEND_API_KEY: 'x' }).warnings.join(), /CONTACT_EMAIL/)
  assert.deepEqual(env.validateEnv(base).warnings, [])
})
