const { isClientRole } = require('../modules/auth/auth.roles')
const { sql, getPool } = require('../config/database')
const { fail } = require('../utils/apiResponse')

async function clientPortalAuth(req, res, next) {
  const user = req.authUser

  if (!user) {
    return fail(res, 'Client portal authentication is required', 401)
  }

  if (!isClientRole(user.role) || !user.clientId) {
    return fail(res, 'Client role is required', 403)
  }

  try {
    const clientId = Number(user.clientId)
    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, clientId)
      .query('SELECT TOP 1 Status FROM dbo.Clients WHERE Id = @ClientId;')

    const status = result.recordset[0]?.Status

    if (status !== 'Active') {
      const message = status === 'Rejected'
        ? 'Account rejected. Please update your registered details with original business information, not demo or testing details.'
        : 'Account not activated. Please wait for admin approval or update your registered details with original business information, not demo or testing details.'
      return fail(res, message, 403)
    }

    req.clientAuth = {
      userId: Number(user.id),
      clientId,
      email: user.email,
      role: user.role,
      clientStatus: status,
    }

    return next()
  } catch (error) {
    return next(error)
  }
}

module.exports = { clientPortalAuth }
