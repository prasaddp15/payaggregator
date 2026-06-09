const crypto = require('crypto')
const { sql, getPool } = require('../../config/database')
const { LEDGER_DIRECTION, PAYMENT_TRANSACTION_STATUS, REFUND_STATUS } = require('../../constants/status.constants')
const { clientCallbackLogService } = require('../callback/clientCallbackLog.service')
const { feeCalculationService } = require('../fee/feeCalculation.service')
const { riskProfileService } = require('../risk/riskProfile.service')

function httpError(message, statusCode = 400) {
  const error = new Error(message)
  error.statusCode = statusCode
  return error
}

async function insertLedgerDebit(transaction, payload) {
  const balanceResult = await new sql.Request(transaction)
    .input('ClientId', sql.BigInt, payload.clientId)
    .input('Currency', sql.NVarChar(20), payload.currency)
    .query(`
      SELECT TOP 1 BalanceAfter
      FROM dbo.ClientLedger WITH (UPDLOCK, HOLDLOCK)
      WHERE ClientId = @ClientId
        AND Currency = @Currency
      ORDER BY CreatedAt DESC, Id DESC;
    `)

  const balanceBefore = Number(balanceResult.recordset[0]?.BalanceAfter ?? 0)
  const netAmount = Number(payload.amount || 0) + Number(payload.feeAmount || 0)
  const balanceAfter = balanceBefore - netAmount

  const result = await new sql.Request(transaction)
    .input('ClientId', sql.BigInt, payload.clientId)
    .input('ReferenceType', sql.NVarChar(50), 'REFUND')
    .input('ReferenceId', sql.BigInt, payload.referenceId)
    .input('EntryType', sql.NVarChar(60), 'REFUND')
    .input('Direction', sql.NVarChar(20), LEDGER_DIRECTION.DEBIT)
    .input('Currency', sql.NVarChar(20), payload.currency)
    .input('GrossAmount', sql.Decimal(18, 2), payload.amount)
    .input('FeeAmount', sql.Decimal(18, 2), payload.feeAmount)
    .input('NetAmount', sql.Decimal(18, 2), netAmount)
    .input('BalanceBefore', sql.Decimal(18, 2), balanceBefore)
    .input('BalanceAfter', sql.Decimal(18, 2), balanceAfter)
    .input('GatewayId', sql.BigInt, payload.gatewayId || null)
    .input('GatewayTransactionId', sql.NVarChar(200), payload.gatewayTransactionId || null)
    .input('Remarks', sql.NVarChar(1000), payload.remarks || null)
    .input('CreatedBy', sql.BigInt, payload.createdBy || null)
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
        Remarks,
        CreatedBy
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
        @Remarks,
        @CreatedBy
      );
    `)

  return result.recordset[0]
}

const refundService = {
  async create(payload, adminId = null) {
    const pool = await getPool()
    const dbTransaction = new sql.Transaction(pool)

    await dbTransaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)

    try {
      const originalResult = await new sql.Request(dbTransaction)
        .input('Id', sql.BigInt, payload.originalTransactionId)
        .query(`
          SELECT TOP 1 *
          FROM dbo.PaymentTransaction WITH (UPDLOCK, HOLDLOCK)
          WHERE Id = @Id;
        `)
      const original = originalResult.recordset[0]

      if (!original) throw httpError('Original transaction not found', 404)
      if (String(original.TransactionType).toUpperCase() !== 'PAYIN') throw httpError('Refund is allowed only for pay-in transactions')
      if (payload.clientId && Number(payload.clientId) !== Number(original.ClientId)) throw httpError('Refund client does not match original transaction')

      const amount = Number(payload.amount || original.Amount || 0)
      if (amount <= 0) throw httpError('Refund amount must be greater than zero')
      if (amount > Number(original.Amount || 0)) throw httpError('Refund amount cannot exceed original transaction amount')

      const feeCalculation = await feeCalculationService.calculate({
        clientId: original.ClientId,
        gatewayId: original.GatewayId,
        amount,
        transactionType: 'REFUND',
        currency: original.Currency,
        trafficType: original.TrafficType,
      })
      const feeAmount = Number(payload.feeAmount ?? feeCalculation.clientFeeAmount ?? 0)
      const status = payload.status || REFUND_STATUS.SUCCESS

      const refundResult = await new sql.Request(dbTransaction)
        .input('OriginalTransactionId', sql.BigInt, original.Id)
        .input('ClientId', sql.BigInt, original.ClientId)
        .input('GatewayId', sql.BigInt, payload.gatewayId || original.GatewayId || null)
        .input('RefundReferenceId', sql.NVarChar(150), payload.refundReferenceId || `refund_${crypto.randomUUID()}`)
        .input('GatewayRefundId', sql.NVarChar(200), payload.gatewayRefundId || null)
        .input('Amount', sql.Decimal(18, 2), amount)
        .input('FeeAmount', sql.Decimal(18, 2), feeAmount)
        .input('Status', sql.NVarChar(40), status)
        .input('Reason', sql.NVarChar(1000), payload.reason || null)
        .input('CreatedBy', sql.BigInt, adminId || payload.createdBy || null)
        .query(`
          INSERT INTO dbo.RefundTransaction (
            OriginalTransactionId,
            ClientId,
            GatewayId,
            RefundReferenceId,
            GatewayRefundId,
            Amount,
            FeeAmount,
            Status,
            Reason,
            CreatedBy
          )
          OUTPUT INSERTED.*
          VALUES (
            @OriginalTransactionId,
            @ClientId,
            @GatewayId,
            @RefundReferenceId,
            @GatewayRefundId,
            @Amount,
            @FeeAmount,
            @Status,
            @Reason,
            @CreatedBy
          );
        `)
      const refund = refundResult.recordset[0]

      await new sql.Request(dbTransaction)
        .input('Id', sql.BigInt, original.Id)
        .input('Status', sql.NVarChar(40), PAYMENT_TRANSACTION_STATUS.REFUNDED)
        .query(`
          UPDATE dbo.PaymentTransaction
          SET Status = @Status,
              UpdatedAt = SYSUTCDATETIME()
          WHERE Id = @Id;
        `)

      let ledgerEntry = null
      if (status === REFUND_STATUS.SUCCESS) {
        ledgerEntry = await insertLedgerDebit(dbTransaction, {
          clientId: original.ClientId,
          referenceId: refund.Id,
          currency: original.Currency,
          amount,
          feeAmount,
          gatewayId: original.GatewayId,
          gatewayTransactionId: original.GatewayTransactionId,
          remarks: `Refund:${refund.RefundReferenceId}`,
          createdBy: adminId || payload.createdBy || null,
        })
      }

      await dbTransaction.commit()

      await riskProfileService.recordRefund({
        clientId: original.ClientId,
        playerId: original.PlayerId,
      })

      let callbackLog = null
      if (original.CallbackUrl) {
        callbackLog = await clientCallbackLogService.createAndDispatch({
          clientId: original.ClientId,
          transactionId: original.Id,
          referenceType: 'REFUND',
          referenceId: refund.Id,
          callbackUrl: original.CallbackUrl,
          payload: {
            type: 'REFUND',
            refundReferenceId: refund.RefundReferenceId,
            internalTransactionId: original.InternalTransactionId,
            gatewayTransactionId: original.GatewayTransactionId,
            amount,
            feeAmount,
            status,
          },
        })
      }

      return {
        ...refund,
        LedgerEntryId: ledgerEntry?.Id || null,
        CallbackLogId: callbackLog?.Id || null,
        CallbackStatus: callbackLog?.Status || null,
      }
    } catch (error) {
      await dbTransaction.rollback()
      throw error
    }
  },

  async list() {
    const pool = await getPool()
    const result = await pool.request().query(`
      SELECT
        rt.*,
        c.CompanyName,
        gp.Name AS GatewayName,
        gp.Code AS GatewayCode
      FROM dbo.RefundTransaction rt
      INNER JOIN dbo.Clients c ON c.Id = rt.ClientId
      LEFT JOIN dbo.GatewayProvider gp ON gp.Id = rt.GatewayId
      ORDER BY rt.CreatedAt DESC, rt.Id DESC;
    `)
    return result.recordset
  },
}

module.exports = { refundService }
