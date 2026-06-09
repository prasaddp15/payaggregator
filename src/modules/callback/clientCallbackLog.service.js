const { sql, getPool } = require('../../config/database')
const { CALLBACK_STATUS } = require('../../constants/status.constants')

const CALLBACK_TIMEOUT_MS = 8000
const MAX_RESPONSE_BODY_LENGTH = 4000

function truncate(value, maxLength = MAX_RESPONSE_BODY_LENGTH) {
  const text = String(value || '')
  return text.length > maxLength ? text.slice(0, maxLength) : text
}

const clientCallbackLogService = {
  async createPending(payload) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, payload.clientId)
      .input('TransactionId', sql.BigInt, payload.transactionId || null)
      .input('ReferenceType', sql.NVarChar(50), payload.referenceType)
      .input('ReferenceId', sql.BigInt, payload.referenceId)
      .input('CallbackUrl', sql.NVarChar(1000), payload.callbackUrl)
      .input('PayloadJson', sql.NVarChar(sql.MAX), JSON.stringify(payload.payload || {}))
      .input('Status', sql.NVarChar(40), CALLBACK_STATUS.PENDING)
      .query(`
        INSERT INTO dbo.ClientCallbackLog (
          ClientId,
          TransactionId,
          ReferenceType,
          ReferenceId,
          CallbackUrl,
          PayloadJson,
          Status
        )
        OUTPUT INSERTED.*
        VALUES (
          @ClientId,
          @TransactionId,
          @ReferenceType,
          @ReferenceId,
          @CallbackUrl,
          @PayloadJson,
          @Status
        );
      `)
    return result.recordset[0]
  },

  async recordAttempt(id, result) {
    const pool = await getPool()
    const status = result.success ? CALLBACK_STATUS.SUCCESS : CALLBACK_STATUS.FAILED
    const updateResult = await pool
      .request()
      .input('Id', sql.BigInt, id)
      .input('ResponseStatusCode', sql.Int, result.responseStatusCode || null)
      .input('ResponseBody', sql.NVarChar(sql.MAX), result.responseBody || null)
      .input('Status', sql.NVarChar(40), status)
      .query(`
        UPDATE dbo.ClientCallbackLog
        SET ResponseStatusCode = @ResponseStatusCode,
            ResponseBody = @ResponseBody,
            RetryCount = RetryCount + 1,
            Status = @Status,
            LastTriedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.*
        WHERE Id = @Id;
      `)
    return updateResult.recordset[0] || null
  },

  async send(callbackLog) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), CALLBACK_TIMEOUT_MS)

    try {
      const response = await fetch(callbackLog.CallbackUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-oneroute-callback-id': String(callbackLog.Id),
          'x-oneroute-reference-type': callbackLog.ReferenceType,
          'x-oneroute-reference-id': String(callbackLog.ReferenceId),
        },
        body: callbackLog.PayloadJson,
        signal: controller.signal,
      })
      const responseBody = await response.text().catch(() => '')

      return this.recordAttempt(callbackLog.Id, {
        success: response.ok,
        responseStatusCode: response.status,
        responseBody: truncate(responseBody),
      })
    } catch (error) {
      return this.recordAttempt(callbackLog.Id, {
        success: false,
        responseStatusCode: null,
        responseBody: truncate(error.message),
      })
    } finally {
      clearTimeout(timeout)
    }
  },

  async createAndDispatch(payload) {
    const callbackLog = await this.createPending(payload)
    return this.send(callbackLog)
  },

  async listPending(limit = 100) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('Limit', sql.Int, limit)
      .input('PendingStatus', sql.NVarChar(40), CALLBACK_STATUS.PENDING)
      .input('FailedStatus', sql.NVarChar(40), CALLBACK_STATUS.FAILED)
      .query(`
        SELECT TOP (@Limit) *
        FROM dbo.ClientCallbackLog
        WHERE Status IN (@PendingStatus, @FailedStatus)
          AND RetryCount < 5
        ORDER BY CreatedAt ASC, Id ASC;
      `)
    return result.recordset
  },

  async retryPending(limit = 50) {
    const pending = await this.listPending(limit)
    const results = []

    for (const callbackLog of pending) {
      results.push(await this.send(callbackLog))
    }

    return results
  },
}

module.exports = { clientCallbackLogService }
