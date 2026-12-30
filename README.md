# okkar_portfolio

Personal portfolio website with an arcade theme.

- **Frontend** (`/client`): React + Vite + Tailwind CSS
- **Backend** (`/server`): Node.js + Express + Prisma
- **Database**: PostgreSQL (Supabase compatible via `DATABASE_URL`)

In production one Express service serves both the API and the built client.

## Setup

1. Copy `.env.example` to `.env` (repo root or `server/`) and fill it in.
   The server refuses to start, with a message naming the problem, if a
   required variable is missing or malformed.
2. Install dependencies:
   - `cd client && npm install`
   - `cd server && npm install`
3. Generate the Prisma client and run migrations:
   - `cd server && npm run prisma:generate`
   - `cd server && npm run prisma:migrate`
4. Start both:
   - Frontend: `cd client && npm run dev` → http://localhost:5173
   - Backend: `cd server && npm run dev` → http://localhost:4000

## Checking your work

From the repo root:

| Command | What it does |
| --- | --- |
| `npm run verify` | Lint, build the client, then run every test. Run this before pushing. |
| `npm test` | Server tests (`node:test`) and client tests (Vitest). |
| `npm run lint` | ESLint on the client. |
| `npm run build` | Production build of the client into `client/dist`. |

GitHub Actions runs the same checks on every push. The tests need no database.
A few server tests check the built client and are skipped until `client/dist`
exists, which is why `verify` builds first.

## Editing the site

- **Content** (name, bio, projects, skills, links): `client/src/data/content.js`.
- **Theme colours**: see [client/README.md](client/README.md). One picked
  colour drives the whole look; no colour is written anywhere else.

## API

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness check (used by Render). Not rate limited. |
| `POST` | `/api/contacts` | Contact form: `{ name, email, message }`. |

Responses are always `{ success: true, data }` or
`{ success: false, error: { code, message, fields? } }`.

## Deployment

There are two independent ways to run the site. Cloudflare Pages needs no server
or database: it emails you each contact message. Render runs the Express server
and stores messages in Postgres.

### Cloudflare Pages

| Setting | Value |
| --- | --- |
| Root directory | `client` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Production branch | The branch to publish |
| `NODE_VERSION` | `24` |
| `RESEND_API_KEY` | A key from https://resend.com. Add it as a secret. |
| `CONTACT_EMAIL` | Where messages go: your Resend account's own address |

Set the last two for the running site, not only for the build, and redeploy
after changing them. Until both are set, the contact form says messages can't be
sent. The form is handled by `client/functions/api/contacts.js`; messages are
emailed, not stored. Leave `VITE_API_BASE_URL` unset.

The build also writes `_headers` (security headers and caching) and `404.html`;
see `client/scripts/cloudflarePages.mjs`.

The build also writes the link preview tags, `robots.txt` and `sitemap.xml` for
the project's `pages.dev` address. With a custom domain, set `VITE_SITE_URL` to
it (on Render too, so both copies name the same address).

### Render

`render.yaml` describes a single Node web service named `okkar`: it builds the
client, runs migrations, and starts Express, which serves the API and the
static client. Render uses `/api/health` as the health check. In the dashboard:

- Set `DATABASE_URL`.
- To be emailed about new messages, create a key at https://resend.com and set
  `RESEND_API_KEY` and `CONTACT_EMAIL`. Without them, messages are only stored.
- Set `ALLOWED_ORIGINS` to every address the site is served from, for example
  `https://okkar.onrender.com,https://your-project.pages.dev`. The contact form
  is blocked by the browser on any address not listed.
