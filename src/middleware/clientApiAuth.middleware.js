const { env } = require('../config/env')
const { sql, getPool } = require('../config/database')
const { fail } = require('../utils/apiResponse')

async function clientApiAuth(req, res, next) {
  const apiKey = req.header(env.clientApiKeyHeader)

  if (!apiKey) {
    return fail(res, 'Client API key is required', 401)
  }

  try {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('ApiKey', sql.NVarChar(150), apiKey)
      .query(`
        SELECT TOP 1
          c.Id AS ClientId,
          c.CompanyName,
          c.Status AS ClientStatus,
          cred.Id AS CredentialId,
          cred.ApiSecretHash,
          cred.ApiSecretEncrypted,
          cred.ExpiresAt
        FROM dbo.ClientApiCredential cred
        INNER JOIN dbo.Clients c ON c.Id = cred.ClientId
        WHERE cred.ApiKey = @ApiKey
          AND cred.IsActive = 1
          AND (cred.ExpiresAt IS NULL OR cred.ExpiresAt > SYSUTCDATETIME());
      `)

    const credential = result.recordset[0]

    if (!credential) {
      return fail(res, 'Invalid or inactive client API key', 401)
    }

    if (credential.ClientStatus !== 'Active') {
      return fail(res, 'Client account is not allowed to use API access', 403)
    }

    req.clientAuth = {
      apiKey,
      clientId: credential.ClientId,
      companyName: credential.CompanyName,
      credentialId: credential.CredentialId,
      clientStatus: credential.ClientStatus,
    }

    req.clientCredential = {
      apiSecretHash: credential.ApiSecretHash,
      apiSecretEncrypted: credential.ApiSecretEncrypted,
      expiresAt: credential.ExpiresAt,
    }

    return next()
  } catch (error) {
    return next(error)
  }
}

module.exports = { clientApiAuth }
