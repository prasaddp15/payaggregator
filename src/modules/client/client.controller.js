const { sql, getPool } = require('../../config/database')
const { asyncHandler } = require('../../utils/asyncHandler')
const { success } = require('../../utils/apiResponse')

function httpError(message, statusCode = 400) {
  const error = new Error(message)
  error.statusCode = statusCode
  return error
}

async function updateClientStatus(clientId, status) {
  const pool = await getPool()
  const result = await pool
    .request()
    .input('ClientId', sql.BigInt, clientId)
    .input('Status', sql.NVarChar(40), status)
    .query(`
      UPDATE dbo.Clients
      SET Status = @Status,
          UpdatedAt = SYSUTCDATETIME()
      OUTPUT
        INSERTED.Id,
        INSERTED.CompanyName,
        INSERTED.BusinessType,
        INSERTED.Website,
        INSERTED.Country,
        INSERTED.ContactName,
        INSERTED.ContactEmail,
        INSERTED.ContactPhone,
        INSERTED.MonthlyVolume,
        INSERTED.PreferredSettlementCurrency,
        INSERTED.UsdtNetwork,
        INSERTED.UsdtWalletAddress,
        INSERTED.CallbackUrl,
        INSERTED.Status,
        INSERTED.CreatedAt,
        INSERTED.UpdatedAt
      WHERE Id = @ClientId;
    `)

  const client = result.recordset[0]
  if (!client) throw httpError('Client account not found', 404)
  return client
}

const clientController = {
  list: asyncHandler(async (req, res) => {
    const pool = await getPool()
    const result = await pool
      .request()
      .query(`
        SELECT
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
          c.Status,
          c.CreatedAt,
          c.UpdatedAt,
          u.FullName AS UserFullName,
          u.Email AS UserEmail,
          u.LastLoginAt,
          COUNT(cred.Id) AS CredentialCount
        FROM dbo.Clients c
        LEFT JOIN dbo.Users u ON u.ClientId = c.Id AND u.Role LIKE 'CLIENT_%'
        LEFT JOIN dbo.ClientApiCredential cred ON cred.ClientId = c.Id
        GROUP BY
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
          c.Status,
          c.CreatedAt,
          c.UpdatedAt,
          u.FullName,
          u.Email,
          u.LastLoginAt
        ORDER BY
          CASE c.Status
            WHEN 'PendingReview' THEN 1
            WHEN 'Active' THEN 2
            WHEN 'Rejected' THEN 3
            ELSE 4
          END,
          c.CreatedAt DESC,
          c.Id DESC;
      `)

    return success(res, result.recordset)
  }),

  approve: asyncHandler(async (req, res) => {
    const client = await updateClientStatus(Number(req.params.id), 'Active')
    return success(res, client, 'Client account approved')
  }),

  reject: asyncHandler(async (req, res) => {
    const client = await updateClientStatus(Number(req.params.id), 'Rejected')
    return success(res, client, 'Client account rejected')
  }),
}

module.exports = { clientController }
