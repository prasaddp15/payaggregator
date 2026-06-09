const { success } = require('../../utils/apiResponse')
const { getPool } = require('../../config/database')

const healthController = {
  status(req, res) {
    return success(res, {
      service: 'oneroute-backend',
      status: 'healthy',
      timestamp: new Date().toISOString(),
    })
  },

  async database(req, res, next) {
    try {
      const pool = await getPool()
      const result = await pool.request().query('SELECT DB_NAME() AS databaseName, SYSUTCDATETIME() AS currentTime')
      return success(res, {
        status: 'connected',
        ...result.recordset[0],
      })
    } catch (error) {
      return next(error)
    }
  },
}

module.exports = { healthController }
