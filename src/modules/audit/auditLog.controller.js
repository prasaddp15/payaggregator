const { sql, getPool } = require('../../config/database')
const { success } = require('../../utils/apiResponse')

const auditLogController = {
  async list(req, res) {
    const pool = await getPool()
    const limit = Math.min(Number(req.query.limit || 100), 500)
    const result = await pool
      .request()
      .input('Limit', sql.Int, limit)
      .query(`
        SELECT TOP (@Limit)
          Id,
          AdminUserId,
          Action,
          EntityType,
          EntityId,
          OldValueJson,
          NewValueJson,
          IpAddress,
          CreatedAt
        FROM dbo.AdminAuditLog
        ORDER BY Id DESC;
      `)

    return success(res, result.recordset)
  },
}

module.exports = { auditLogController }
