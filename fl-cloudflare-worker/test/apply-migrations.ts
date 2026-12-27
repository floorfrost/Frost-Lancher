import { applyD1Migrations, env, type D1Migration } from 'cloudflare:test'

const migrations = (env as typeof env & { TEST_MIGRATIONS?: D1Migration[] }).TEST_MIGRATIONS
if (migrations && migrations.length > 0) {
  await applyD1Migrations(env.DB, migrations)
}
