const { sql, getPool } = require('../../config/database')
const { WEBHOOK_PROCESSED_STATUS } = require('../../constants/status.constants')

const webhookRepository = {
  async findGatewayWithCredential(gatewayCode, environment = 'Sandbox') {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('Code', sql.NVarChar(50), gatewayCode)
      .input('Environment', sql.NVarChar(30), environment)
      .query(`
        SELECT TOP 1
          gp.Id AS GatewayId,
          gp.Code,
          gp.Name,
          cred.WebhookSecretEncrypted
        FROM dbo.GatewayProvider gp
        LEFT JOIN dbo.GatewayCredential cred
          ON cred.GatewayId = gp.Id
         AND cred.Environment = @Environment
         AND cred.IsActive = 1
        WHERE gp.Code = @Code
          AND gp.IsActive = 1
        ORDER BY cred.Id DESC;
      `)
    return result.recordset[0] || null
  },

  async createWebhookLog(payload) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('GatewayId', sql.BigInt, payload.gatewayId || null)
      .input('TransactionId', sql.BigInt, payload.transactionId || null)
      .input('GatewayTransactionId', sql.NVarChar(200), payload.gatewayTransactionId || null)
      .input('RawPayload', sql.NVarChar(sql.MAX), payload.rawPayload)
      .input('Signature', sql.NVarChar(500), payload.signature || null)
      .input('IsValid', sql.Bit, payload.isValid)
      .input('ProcessedStatus', sql.NVarChar(50), payload.processedStatus)
      .input('ErrorMessage', sql.NVarChar(1000), payload.errorMessage || null)
      .query(`
        INSERT INTO dbo.PaymentWebhookLog (
          GatewayId,
          TransactionId,
          GatewayTransactionId,
          RawPayload,
          Signature,
          IsValid,
          ProcessedStatus,
          ErrorMessage
        )
        OUTPUT INSERTED.*
        VALUES (
          @GatewayId,
          @TransactionId,
          @GatewayTransactionId,
          @RawPayload,
          @Signature,
          @IsValid,
          @ProcessedStatus,
          @ErrorMessage
        );
      `)
    return result.recordset[0]
  },

  async findProcessedDuplicate({ gatewayId, signature, gatewayTransactionId, rawPayload }) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('GatewayId', sql.BigInt, gatewayId)
      .input('Signature', sql.NVarChar(500), signature || null)
      .input('GatewayTransactionId', sql.NVarChar(200), gatewayTransactionId || null)
      .input('RawPayload', sql.NVarChar(sql.MAX), rawPayload || null)
      .input('AcceptedStatus', sql.NVarChar(50), WEBHOOK_PROCESSED_STATUS.ACCEPTED)
      .input('DuplicateStatus', sql.NVarChar(50), WEBHOOK_PROCESSED_STATUS.DUPLICATE)
      .query(`
        SELECT TOP 1 *
        FROM dbo.PaymentWebhookLog
        WHERE GatewayId = @GatewayId
          AND IsValid = 1
          AND ProcessedStatus IN (@AcceptedStatus, @DuplicateStatus)
          AND (
            (@Signature IS NOT NULL AND Signature = @Signature)
            OR (
              @GatewayTransactionId IS NOT NULL
              AND GatewayTransactionId = @GatewayTransactionId
              AND RawPayload = @RawPayload
            )
          )
        ORDER BY Id ASC;
      `)
    return result.recordset[0] || null
  },
}

module.exports = { webhookRepository }
