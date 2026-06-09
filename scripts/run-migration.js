const fs = require('fs')
const path = require('path')
const { getPool } = require('../src/config/database')

async function run() {
  const migrationArg = process.argv[2]

  if (!migrationArg) {
    throw new Error('Migration file path is required. Example: node scripts/run-migration.js database/migrations/002_auth_schema.sql')
  }

  const migrationPath = path.resolve(process.cwd(), migrationArg)
  const sqlText = fs.readFileSync(migrationPath, 'utf8')
  const pool = await getPool()

  await pool.request().batch(sqlText)
  console.log(`Migration applied: ${migrationArg}`)
  await pool.close()
}

run().catch((error) => {
  console.error(error)
  process.exit(1)
})
