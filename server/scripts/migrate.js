/**
 * Runs the database migrations on deploy.
 *
 * Normally this is just `prisma migrate deploy`. Prisma refuses (P3005) when
 * a database has tables but no migration history, which is the case for one
 * created before this project had migrations. Then, once only: run the first
 * migration (it only adds what is missing, and never touches existing rows),
 * record it as applied, and carry on as normal.
 */
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const FIRST_MIGRATION = '20261222000000_init'

const serverDir = path.join(__dirname, '..')
const prismaCli = path.join(path.dirname(require.resolve('prisma/package.json')), 'build', 'index.js')

function prisma(...args) {
  const result = spawnSync(process.execPath, [prismaCli, ...args], { cwd: serverDir, encoding: 'utf8' })
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
  process.stdout.write(output)
  return { ok: result.status === 0, output }
}

function migrate() {
  const first = prisma('migrate', 'deploy')
  if (first.ok) return true
  if (!first.output.includes('P3005')) return false

  console.log('[migrate] Existing database without migration history: adding it.')
  return (
    prisma(
      'db', 'execute',
      '--file', `prisma/migrations/${FIRST_MIGRATION}/migration.sql`,
      '--schema', 'prisma/schema.prisma',
    ).ok &&
    prisma('migrate', 'resolve', '--applied', FIRST_MIGRATION).ok &&
    prisma('migrate', 'deploy').ok
  )
}

process.exit(migrate() ? 0 : 1)
