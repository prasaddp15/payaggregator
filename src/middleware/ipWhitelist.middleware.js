const { sql, getPool } = require('../config/database')
const { env } = require('../config/env')
const { fail } = require('../utils/apiResponse')

function normalizeIp(ip) {
  return String(ip || '').replace('::ffff:', '')
}

async function ipWhitelist(req, res, next) {
  const clientId = req.clientAuth?.clientId
  const clientIp = normalizeIp(req.ip || req.socket?.remoteAddress)

  req.clientIp = clientIp

  if (!clientId) {
    return fail(res, 'Client authentication is required before IP whitelist validation', 401)
  }

  try {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, clientId)
      .query(`
        SELECT IpAddress
        FROM dbo.ClientIpWhitelist
        WHERE ClientId = @ClientId
          AND IsActive = 1;
      `)

    const allowedIps = result.recordset.map((row) => normalizeIp(row.IpAddress))

    if (allowedIps.length === 0) {
      if (env.requireClientIpWhitelist) {
        return fail(res, 'Client IP whitelist is required before API access is allowed', 403, {
          ip: clientIp,
        })
      }
      return next()
    }

    if (!allowedIps.includes(clientIp)) {
      return fail(res, 'Request IP is not whitelisted for this client', 403, {
        ip: clientIp,
      })
    }

    return next()
  } catch (error) {
    return next(error)
  }
}

module.exports = { ipWhitelist }
