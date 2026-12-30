/**
 * POST /api/contacts on Cloudflare Pages: emails the site owner through
 * Resend. The Pages site has no server or database, so the email is the only
 * copy, and the visitor is only told "sent" once Resend has accepted it.
 *
 * Same rules and response shapes as the Express endpoint
 * (server/src/controllers/contactController.js), so the form works with both.
 *
 * Every file in functions/ becomes a public route: keep tests and helpers out.
 */
import { toContactPayload, validateContact } from '../../src/lib/contactValidation.js'

const RESEND_URL = 'https://api.resend.com/emails'
const TIMEOUT_MS = 10_000
const MAX_BODY_BYTES = 10 * 1024
const MAX_HONEYPOT = 200
const KNOWN_FIELDS = ['name', 'email', 'message', 'website']

const reply = (status, body, headers = {}) =>
  Response.json(body, {
    status,
    // The _headers file does not apply to functions.
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  })

const fail = (status, code, message, { fields, headers } = {}) =>
  reply(status, { success: false, error: { code, message, ...(fields ? { fields } : {}) } }, headers)

const unavailable = () =>
  fail(503, 'service_unavailable', 'The service is temporarily unavailable. Please try again shortly.')

const invalid = (fields) => fail(400, 'validation_error', 'Please check the submitted fields.', { fields })

/** True once Resend has accepted the email. Logs carry no visitor details. */
async function sendEmail({ name, email, message }, { apiKey, to, from }) {
  try {
    const response = await fetch(RESEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      // Plain text only, so nothing a visitor types can become markup.
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: email,
        subject: `New portfolio message from ${name}`,
        text: `${message}\n\n--\n${name}\n${email}`,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (response.ok) return true
    console.error(`[contact] Resend answered ${response.status}; the message was not sent.`)
  } catch (error) {
    console.error(`[contact] Could not reach Resend (${error.name}); the message was not sent.`)
  }
  return false
}

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') {
    return fail(405, 'method_not_allowed', 'Use POST for this endpoint.', { headers: { Allow: 'POST' } })
  }

  // Also keeps other websites out: a browser must ask permission before
  // sending JSON across origins, and the 405 above refuses it.
  if (!/^application\/json\s*(;|$)/i.test(request.headers.get('content-type') ?? '')) {
    return fail(415, 'unsupported_media_type', 'Request body must be JSON encoded as UTF-8.')
  }

  const tooLarge = () => fail(413, 'payload_too_large', 'Request body is too large.')
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) return tooLarge()
  const raw = await request.arrayBuffer()
  if (raw.byteLength > MAX_BODY_BYTES) return tooLarge()

  let body
  try {
    body = JSON.parse(new TextDecoder().decode(raw))
  } catch {
    return fail(400, 'invalid_json', 'Request body must be valid JSON.')
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) return invalid({ _payload: 'Expected an object.' })
  if (Object.keys(body).some((key) => !KNOWN_FIELDS.includes(key))) return invalid({ _payload: 'Unknown field.' })

  const fields = validateContact(body)
  const { website = '' } = body
  if (typeof website !== 'string' || website.length > MAX_HONEYPOT) fields.website = 'Invalid value.'
  if (Object.keys(fields).length > 0) return invalid(fields)

  // A bot filled in the hidden field: answer like a success, send nothing.
  if (website) return reply(201, { success: true, data: { received: true } })

  const settings = {
    apiKey: env.RESEND_API_KEY?.trim(),
    to: env.CONTACT_EMAIL?.trim(),
    // Resend's shared sender only delivers to the Resend account's own address.
    from: env.CONTACT_FROM?.trim() || 'Portfolio <onboarding@resend.dev>',
  }
  if (!settings.apiKey || !settings.to) {
    console.error('[contact] Set RESEND_API_KEY and CONTACT_EMAIL in the Pages project; the message was not sent.')
    return unavailable()
  }

  const { name, email, message } = toContactPayload(body)
  const sent = await sendEmail({ name, email: email.toLowerCase(), message }, settings)
  return sent ? reply(201, { success: true, data: { received: true } }) : unavailable()
}
