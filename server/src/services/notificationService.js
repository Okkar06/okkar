const env = require('../config/env')

const RESEND_URL = 'https://api.resend.com/emails'
const TIMEOUT_MS = 10_000

/**
 * Emails the site owner about a new contact message, through Resend's HTTP
 * API. Does nothing until RESEND_API_KEY and CONTACT_EMAIL are both set.
 *
 * Plain text only, so nothing a visitor types can become markup. Replying to
 * the email answers the visitor.
 *
 * Never throws: the message is already stored, so a failed email must not be
 * reported to the visitor as a failed submission. The log line carries no
 * visitor details.
 */
async function notifyNewContact({ name, email, message }) {
  const { apiKey, to, from } = env.notifications
  if (!apiKey || !to) return false

  try {
    const response = await fetch(RESEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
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
    console.error(`[notify] Resend answered ${response.status}; the message is saved in the database.`)
  } catch (error) {
    console.error(`[notify] Could not reach Resend (${error.name}); the message is saved in the database.`)
  }
  return false
}

module.exports = { notifyNewContact }
