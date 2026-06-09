const { sql, getPool } = require('../../config/database')

const errorLogService = {
  async record(error, req, statusCode) {
    const pool = await getPool()
    await pool
      .request()
      .input('RequestId', sql.NVarChar(100), req?.requestId || null)
      .input('Method', sql.NVarChar(20), req?.method || null)
      .input('Path', sql.NVarChar(1000), req?.originalUrl || null)
      .input('StatusCode', sql.Int, statusCode || null)
      .input('ErrorName', sql.NVarChar(150), error?.name || null)
      .input('Message', sql.NVarChar(1000), error?.message || 'Unhandled error')
      .input('StackTrace', sql.NVarChar(sql.MAX), error?.stack || null)
      .input('UserId', sql.BigInt, req?.admin?.id || req?.authUser?.id || null)
      .input('ClientId', sql.BigInt, req?.clientAuth?.clientId || req?.authUser?.clientId || null)
      .input('IpAddress', sql.NVarChar(100), req?.ip || null)
      .query(`
        INSERT INTO dbo.ErrorLog (
          RequestId,
          Method,
          Path,
          StatusCode,
          ErrorName,
          Message,
          StackTrace,
          UserId,
          ClientId,
          IpAddress
        )
        VALUES (
          @RequestId,
          @Method,
          @Path,
          @StatusCode,
          @ErrorName,
          @Message,
          @StackTrace,
          @UserId,
          @ClientId,
          @IpAddress
        );
      `)
  },
}

module.exports = { errorLogService }
