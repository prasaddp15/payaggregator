const { sql, getPool } = require('../../config/database')
const { LEDGER_DIRECTION, PAYMENT_TRANSACTION_STATUS } = require('../../constants/status.constants')

const paymentRepository = {
  async findByInternalTransactionId(internalTransactionId) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('InternalTransactionId', sql.NVarChar(150), internalTransactionId)
      .query('SELECT TOP 1 * FROM dbo.PaymentTransaction WHERE InternalTransactionId = @InternalTransactionId')
    return result.recordset[0] || null
  },

  async findByClientOrder({ clientId, clientOrderId, transactionType }) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, clientId)
      .input('ClientOrderId', sql.NVarChar(150), clientOrderId)
      .input('TransactionType', sql.NVarChar(30), transactionType)
      .query(`
        SELECT TOP 1 *
        FROM dbo.PaymentTransaction
        WHERE ClientId = @ClientId
          AND ClientOrderId = @ClientOrderId
          AND TransactionType = @TransactionType;
      `)
    return result.recordset[0] || null
  },

  async findByIdOrInternalTransactionId(transactionId, transactionType) {
    const pool = await getPool()
    const request = pool
      .request()
      .input('TransactionId', sql.NVarChar(150), String(transactionId))
      .input('TransactionType', sql.NVarChar(30), transactionType)

    const result = await request.query(`
      SELECT TOP 1 *
      FROM dbo.PaymentTransaction
      WHERE TransactionType = @TransactionType
        AND (
          InternalTransactionId = @TransactionId
          OR GatewayTransactionId = @TransactionId
          OR TRY_CONVERT(BIGINT, @TransactionId) = Id
        );
    `)
    return result.recordset[0] || null
  },

  async findByGatewayTransactionId(gatewayTransactionId) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('GatewayTransactionId', sql.NVarChar(200), gatewayTransactionId)
      .query(`
        SELECT TOP 1 *
        FROM dbo.PaymentTransaction
        WHERE GatewayTransactionId = @GatewayTransactionId;
      `)
    return result.recordset[0] || null
  },

  async create(payload) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, payload.clientId)
      .input('GatewayId', sql.BigInt, payload.gatewayId || null)
      .input('ClientOrderId', sql.NVarChar(150), payload.clientOrderId)
      .input('IdempotencyKey', sql.NVarChar(200), payload.idempotencyKey || null)
      .input('InternalTransactionId', sql.NVarChar(150), payload.internalTransactionId)
      .input('GatewayTransactionId', sql.NVarChar(200), payload.gatewayTransactionId || null)
      .input('PlayerId', sql.NVarChar(150), payload.playerId)
      .input('TransactionType', sql.NVarChar(30), payload.transactionType)
      .input('TrafficType', sql.NVarChar(30), payload.trafficType)
      .input('Amount', sql.Decimal(18, 2), payload.amount)
      .input('Currency', sql.NVarChar(20), payload.currency)
      .input('Status', sql.NVarChar(40), payload.status)
      .input('GatewayFeePercent', sql.Decimal(9, 4), payload.gatewayFeePercent || 0)
      .input('GatewayFeeAmount', sql.Decimal(18, 2), payload.gatewayFeeAmount || 0)
      .input('ClientFeePercent', sql.Decimal(9, 4), payload.clientFeePercent || 0)
      .input('ClientFeeAmount', sql.Decimal(18, 2), payload.clientFeeAmount || 0)
      .input('FixedFeeAmount', sql.Decimal(18, 2), payload.fixedFeeAmount || 0)
      .input('TaxAmount', sql.Decimal(18, 2), payload.taxAmount || 0)
      .input('NetAmount', sql.Decimal(18, 2), payload.netAmount || 0)
      .input('OurMarginAmount', sql.Decimal(18, 2), payload.ourMarginAmount || 0)
      .input('CallbackUrl', sql.NVarChar(1000), payload.callbackUrl || null)
      .input('RedirectUrl', sql.NVarChar(1000), payload.redirectUrl || null)
      .input('GatewayResponseJson', sql.NVarChar(sql.MAX), payload.gatewayResponseJson ? JSON.stringify(payload.gatewayResponseJson) : null)
      .query(`
        INSERT INTO dbo.PaymentTransaction (
          ClientId,
          GatewayId,
          ClientOrderId,
          IdempotencyKey,
          InternalTransactionId,
          GatewayTransactionId,
          PlayerId,
          TransactionType,
          TrafficType,
          Amount,
          Currency,
          Status,
          GatewayFeePercent,
          GatewayFeeAmount,
          ClientFeePercent,
          ClientFeeAmount,
          FixedFeeAmount,
          TaxAmount,
          NetAmount,
          OurMarginAmount,
          CallbackUrl,
          RedirectUrl,
          GatewayResponseJson
        )
        OUTPUT INSERTED.*
        VALUES (
          @ClientId,
          @GatewayId,
          @ClientOrderId,
          @IdempotencyKey,
          @InternalTransactionId,
          @GatewayTransactionId,
          @PlayerId,
          @TransactionType,
          @TrafficType,
          @Amount,
          @Currency,
          @Status,
          @GatewayFeePercent,
          @GatewayFeeAmount,
          @ClientFeePercent,
          @ClientFeeAmount,
          @FixedFeeAmount,
          @TaxAmount,
          @NetAmount,
          @OurMarginAmount,
          @CallbackUrl,
          @RedirectUrl,
          @GatewayResponseJson
        );
      `)
    return result.recordset[0]
  },

  async applyWebhookStatusWithLedger({ transactionId, status, webhookPayload, webhookLogId }) {
    const pool = await getPool()
    const transaction = new sql.Transaction(pool)

    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)

    try {
      const currentResult = await new sql.Request(transaction)
        .input('Id', sql.BigInt, transactionId)
        .query(`
          SELECT TOP 1 *
          FROM dbo.PaymentTransaction WITH (UPDLOCK, HOLDLOCK)
          WHERE Id = @Id;
        `)

      const current = currentResult.recordset[0]
      if (!current) {
        const error = new Error('Transaction not found for webhook processing')
        error.statusCode = 404
        throw error
      }

      const updatedResult = await new sql.Request(transaction)
        .input('Id', sql.BigInt, transactionId)
        .input('Status', sql.NVarChar(40), status)
        .input('GatewayResponseJson', sql.NVarChar(sql.MAX), JSON.stringify(webhookPayload || {}))
        .query(`
          UPDATE dbo.PaymentTransaction
          SET Status = @Status,
              GatewayResponseJson = @GatewayResponseJson,
              UpdatedAt = SYSUTCDATETIME()
          OUTPUT INSERTED.*
          WHERE Id = @Id;
        `)

      let ledgerEntry = null

      if (status === PAYMENT_TRANSACTION_STATUS.SUCCESS) {
        const entryType = current.TransactionType === 'PAYOUT' ? 'PAYOUT_SUCCESS' : 'PAYIN_SUCCESS'
        const direction = current.TransactionType === 'PAYOUT' ? LEDGER_DIRECTION.DEBIT : LEDGER_DIRECTION.CREDIT
        const feeAmount = Number(current.ClientFeeAmount || 0) + Number(current.FixedFeeAmount || 0) + Number(current.TaxAmount || 0)
        const netAmount = current.TransactionType === 'PAYOUT'
          ? Number(current.Amount || 0) + feeAmount
          : Number(current.NetAmount || 0)

        const existingLedgerResult = await new sql.Request(transaction)
          .input('ReferenceType', sql.NVarChar(50), 'PAYMENT')
          .input('ReferenceId', sql.BigInt, current.Id)
          .input('EntryType', sql.NVarChar(60), entryType)
          .query(`
            SELECT TOP 1 *
            FROM dbo.ClientLedger WITH (UPDLOCK, HOLDLOCK)
            WHERE ReferenceType = @ReferenceType
              AND ReferenceId = @ReferenceId
              AND EntryType = @EntryType;
          `)

        ledgerEntry = existingLedgerResult.recordset[0] || null

        if (!ledgerEntry) {
          const balanceResult = await new sql.Request(transaction)
            .input('ClientId', sql.BigInt, current.ClientId)
            .input('Currency', sql.NVarChar(20), current.Currency)
            .query(`
              SELECT TOP 1 BalanceAfter
              FROM dbo.ClientLedger WITH (UPDLOCK, HOLDLOCK)
              WHERE ClientId = @ClientId
                AND Currency = @Currency
              ORDER BY CreatedAt DESC, Id DESC;
            `)

          const balanceBefore = Number(balanceResult.recordset[0]?.BalanceAfter ?? 0)
          const balanceAfter = direction === LEDGER_DIRECTION.CREDIT ? balanceBefore + netAmount : balanceBefore - netAmount

          const ledgerResult = await new sql.Request(transaction)
            .input('ClientId', sql.BigInt, current.ClientId)
            .input('ReferenceType', sql.NVarChar(50), 'PAYMENT')
            .input('ReferenceId', sql.BigInt, current.Id)
            .input('EntryType', sql.NVarChar(60), entryType)
            .input('Direction', sql.NVarChar(20), direction)
            .input('Currency', sql.NVarChar(20), current.Currency)
            .input('GrossAmount', sql.Decimal(18, 2), current.Amount)
            .input('FeeAmount', sql.Decimal(18, 2), feeAmount)
            .input('NetAmount', sql.Decimal(18, 2), netAmount)
            .input('BalanceBefore', sql.Decimal(18, 2), balanceBefore)
            .input('BalanceAfter', sql.Decimal(18, 2), balanceAfter)
            .input('GatewayId', sql.BigInt, current.GatewayId || null)
            .input('GatewayTransactionId', sql.NVarChar(200), current.GatewayTransactionId || null)
            .input('Remarks', sql.NVarChar(1000), `WebhookLog:${webhookLogId || ''}`)
            .query(`
              INSERT INTO dbo.ClientLedger (
                ClientId,
                ReferenceType,
                ReferenceId,
                EntryType,
                Direction,
                Currency,
                GrossAmount,
                FeeAmount,
                NetAmount,
                BalanceBefore,
                BalanceAfter,
                GatewayId,
                GatewayTransactionId,
                Remarks
              )
              OUTPUT INSERTED.*
              VALUES (
                @ClientId,
                @ReferenceType,
                @ReferenceId,
                @EntryType,
                @Direction,
                @Currency,
                @GrossAmount,
                @FeeAmount,
                @NetAmount,
                @BalanceBefore,
                @BalanceAfter,
                @GatewayId,
                @GatewayTransactionId,
                @Remarks
              );
            `)

          ledgerEntry = ledgerResult.recordset[0]
        }
      }

      await transaction.commit()

      return {
        transaction: updatedResult.recordset[0],
        ledgerEntry,
      }
    } catch (error) {
      await transaction.rollback()
      throw error
    }
  },
}

module.exports = { paymentRepository }
