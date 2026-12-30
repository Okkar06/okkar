/** GET /api/health: the contact form pings this to wake a sleeping server. */
export const onRequest = () =>
  Response.json({ success: true, data: { status: 'ok' } }, { headers: { 'Cache-Control': 'no-store' } })
