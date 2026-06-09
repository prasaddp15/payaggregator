const sql = require('mssql')
const { env } = require('./env')

let poolPromise

function getPool() {
  if (!poolPromise) {
    poolPromise = sql.connect(env.mssql)
  }
  return poolPromise
}

module.exports = {
  sql,
  getPool,
}
