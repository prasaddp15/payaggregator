const { sql, getPool } = require('../config/database')
const { IDEMPOTENCY_STATUS } = require('../constants/status.constants')
const { fail } = require('../utils/apiResponse')
const { sha256Raw } = require('../utils/hash')

function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  return `{${Object.keys(value)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
    .join(',')}}`
}

async function idempotency(req, res, next) {
  const key = req.header('idempotency-key') || req.body?.idempotencyKey || null
  const clientId = req.clientAuth?.clientId

  if (!key) {
    return fail(res, 'Idempotency-Key header is required for this request', 400)
  }

  if (!clientId) {
    return fail(res, 'Client authentication is required before idempotency validation', 401)
  }

  const requestHash = sha256Raw(stableStringify(req.body || {}))
  req.idempotencyKey = key
  req.idempotency = {
    key,
    requestHash,
  }

  try {
    const pool = await getPool()
    const existing = await pool
      .request()
      .input('ClientId', sql.BigInt, clientId)
      .input('IdempotencyKey', sql.NVarChar(200), key)
      .query(`
        SELECT TOP 1 *
        FROM dbo.IdempotencyKey
        WHERE ClientId = @ClientId
          AND IdempotencyKey = @IdempotencyKey;
      `)

    const row = existing.recordset[0]

    if (row) {
      if (row.RequestHash !== requestHash) {
        return fail(res, 'Idempotency key was reused with a different request payload', 409)
      }

      if (row.Status === IDEMPOTENCY_STATUS.COMPLETED && row.ResponseJson) {
        res.setHeader('x-idempotent-replay', 'true')
        return res.status(200).json(JSON.parse(row.ResponseJson))
      }

      if (row.Status === IDEMPOTENCY_STATUS.PROCESSING) {
        return fail(res, 'Request with this idempotency key is still processing', 409)
      }
    } else {
      await pool
        .request()
        .input('ClientId', sql.BigInt, clientId)
        .input('IdempotencyKey', sql.NVarChar(200), key)
        .input('ClientOrderId', sql.NVarChar(150), req.body?.clientOrderId || req.body?.orderId || null)
        .input('RequestHash', sql.NVarChar(500), requestHash)
        .input('Status', sql.NVarChar(40), IDEMPOTENCY_STATUS.PROCESSING)
        .query(`
          INSERT INTO dbo.IdempotencyKey (ClientId, IdempotencyKey, ClientOrderId, RequestHash, Status)
          VALUES (@ClientId, @IdempotencyKey, @ClientOrderId, @RequestHash, @Status);
        `)
    }

    const originalJson = res.json.bind(res)
    res.json = (body) => {
      const status = res.statusCode >= 200 && res.statusCode < 400 && body?.success !== false ? IDEMPOTENCY_STATUS.COMPLETED : IDEMPOTENCY_STATUS.FAILED
      pool
        .request()
        .input('ClientId', sql.BigInt, clientId)
        .input('IdempotencyKey', sql.NVarChar(200), key)
        .input('ResponseJson', sql.NVarChar(sql.MAX), JSON.stringify(body))
        .input('Status', sql.NVarChar(40), status)
        .query(`
          UPDATE dbo.IdempotencyKey
          SET ResponseJson = @ResponseJson,
              Status = @Status,
              UpdatedAt = SYSUTCDATETIME()
          WHERE ClientId = @ClientId
            AND IdempotencyKey = @IdempotencyKey;
        `)
        .catch((error) => req.logger?.error('Failed to update idempotency response', { error: error.message }))

      return originalJson(body)
    }

    return next()
  } catch (error) {
    return next(error)
  }
}

module.exports = { idempotency }
