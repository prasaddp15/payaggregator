const crypto = require('crypto')
const { sql, getPool } = require('../../config/database')
const { decryptText, encryptText } = require('../../config/encryption')
const { asyncHandler } = require('../../utils/asyncHandler')
const { sha256 } = require('../../utils/hash')
const { success } = require('../../utils/apiResponse')
const { riskProfileService } = require('../risk/riskProfile.service')

function httpError(message, statusCode = 400) {
  const error = new Error(message)
  error.statusCode = statusCode
  return error
}

function normalizeCallbackUrl(value) {
  const text = String(value || '').trim()
  if (!text) return null

  try {
    const url = new URL(text)
    if (!['http:', 'https:'].includes(url.protocol)) {
      throw httpError('Webhook callback URL must start with http:// or https://')
    }
    return url.toString()
  } catch (error) {
    if (error.statusCode) throw error
    throw httpError('Webhook callback URL is invalid')
  }
}

const clientPortalController = {
  apiCredentials: asyncHandler(async (req, res) => {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, req.clientAuth.clientId)
      .query(`
        SELECT
          Id,
          ApiKey,
          ApiSecretEncrypted,
          IsActive,
          CreatedAt,
          ExpiresAt
        FROM dbo.ClientApiCredential
        WHERE ClientId = @ClientId
        ORDER BY CreatedAt DESC, Id DESC;
      `)

    return success(res, result.recordset.map((row) => ({
      ...row,
      ApiSecret: row.ApiSecretEncrypted ? decryptText(row.ApiSecretEncrypted) : null,
      ApiSecretEncrypted: undefined,
    })))
  }),

  rotateApiSecret: asyncHandler(async (req, res) => {
    const credentialId = Number(req.params.id)
    if (!credentialId) throw httpError('Credential id is required')

    const apiSecret = crypto.randomBytes(32).toString('hex')
    const pool = await getPool()
    const result = await pool
      .request()
      .input('Id', sql.BigInt, credentialId)
      .input('ClientId', sql.BigInt, req.clientAuth.clientId)
      .input('ApiSecretHash', sql.NVarChar(255), sha256(apiSecret))
      .input('ApiSecretEncrypted', sql.NVarChar(1000), encryptText(apiSecret))
      .query(`
        UPDATE dbo.ClientApiCredential
        SET ApiSecretHash = @ApiSecretHash,
            ApiSecretEncrypted = @ApiSecretEncrypted
        OUTPUT
          INSERTED.Id,
          INSERTED.ApiKey,
          INSERTED.IsActive,
          INSERTED.CreatedAt,
          INSERTED.ExpiresAt
        WHERE Id = @Id
          AND ClientId = @ClientId
          AND IsActive = 1;
      `)

    const credential = result.recordset[0]
    if (!credential) throw httpError('API credential not found', 404)

    return success(res, {
      ...credential,
      apiSecret,
      note: 'API secret generated and stored encrypted for this client credential.',
    }, 'API secret generated')
  }),

  profile: asyncHandler(async (req, res) => {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, req.clientAuth.clientId)
      .input('UserId', sql.BigInt, req.clientAuth.userId)
      .query(`
        SELECT TOP 1
          c.Id,
          c.CompanyName,
          c.BusinessType,
          c.Website,
          c.Country,
          c.ContactName,
          c.ContactEmail,
          c.ContactPhone,
          c.MonthlyVolume,
          c.PreferredSettlementCurrency,
          c.UsdtNetwork,
          c.UsdtWalletAddress,
          c.CallbackUrl,
          c.Status AS ClientStatus,
          c.CreatedAt AS ClientCreatedAt,
          c.UpdatedAt AS ClientUpdatedAt,
          u.FullName,
          u.Email,
          u.Role,
          u.Status AS UserStatus,
          u.LastLoginAt
        FROM dbo.Clients c
        LEFT JOIN dbo.Users u ON u.ClientId = c.Id AND u.Id = @UserId
        WHERE c.Id = @ClientId;
      `)

    return success(res, result.recordset[0] || null)
  }),

  webhookSettings: asyncHandler(async (req, res) => {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, req.clientAuth.clientId)
      .query(`
        SELECT TOP 1
          Id,
          CompanyName,
          ContactEmail,
          CallbackUrl,
          Status,
          UpdatedAt,
          CreatedAt
        FROM dbo.Clients
        WHERE Id = @ClientId;
      `)

    return success(res, result.recordset[0] || null)
  }),

  updateWebhookSettings: asyncHandler(async (req, res) => {
    const callbackUrl = normalizeCallbackUrl(req.body?.callbackUrl)
    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, req.clientAuth.clientId)
      .input('CallbackUrl', sql.NVarChar(1000), callbackUrl)
      .query(`
        UPDATE dbo.Clients
        SET CallbackUrl = @CallbackUrl,
            UpdatedAt = SYSUTCDATETIME()
        OUTPUT
          INSERTED.Id,
          INSERTED.CompanyName,
          INSERTED.ContactEmail,
          INSERTED.CallbackUrl,
          INSERTED.Status,
          INSERTED.UpdatedAt,
          INSERTED.CreatedAt
        WHERE Id = @ClientId;
      `)

    return success(res, result.recordset[0] || null, 'Webhook settings updated')
  }),

  riskProfiles: asyncHandler(async (req, res) => {
    return success(res, await riskProfileService.listByClient(req.clientAuth.clientId))
  }),
}

module.exports = { clientPortalController }
