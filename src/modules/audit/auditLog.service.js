const { sql, getPool } = require('../../config/database')

const auditLogService = {
  async record(action) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('AdminUserId', sql.BigInt, action.adminUserId || action.AdminUserId || 0)
      .input('Action', sql.NVarChar(150), action.action || action.Action)
      .input('EntityType', sql.NVarChar(100), action.entityType || action.EntityType)
      .input('EntityId', sql.NVarChar(100), action.entityId || action.EntityId || null)
      .input('OldValueJson', sql.NVarChar(sql.MAX), action.oldValue ? JSON.stringify(action.oldValue) : null)
      .input('NewValueJson', sql.NVarChar(sql.MAX), action.newValue ? JSON.stringify(action.newValue) : null)
      .input('IpAddress', sql.NVarChar(100), action.ipAddress || null)
      .query(`
        INSERT INTO dbo.AdminAuditLog (
          AdminUserId,
          Action,
          EntityType,
          EntityId,
          OldValueJson,
          NewValueJson,
          IpAddress
        )
        OUTPUT INSERTED.*
        VALUES (
          @AdminUserId,
          @Action,
          @EntityType,
          @EntityId,
          @OldValueJson,
          @NewValueJson,
          @IpAddress
        );
      `)

    return result.recordset[0]
  },
}

module.exports = { auditLogService }
