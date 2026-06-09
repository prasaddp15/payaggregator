const { getPool } = require('../src/config/database')
const { clientCallbackLogService } = require('../src/modules/callback/clientCallbackLog.service')

async function run() {
  const limit = Math.min(Number(process.argv[2] || 50), 100)
  const results = await clientCallbackLogService.retryPending(limit)
  console.log(`Callback retry completed. Processed: ${results.length}`)

  const pool = await getPool()
  await pool.close()
}

run().catch((error) => {
  console.error(error)
  process.exit(1)
})

