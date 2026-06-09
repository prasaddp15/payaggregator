const { sql, getPool } = require('../../config/database')
const { CHARGEBACK_STATUS, LEDGER_DIRECTION, PAYMENT_TRANSACTION_STATUS } = require('../../constants/status.constants')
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
    .input('ReferenceType', sql.NVarChar(50), 'CHARGEBACK')
    .input('ReferenceId', sql.BigInt, payload.referenceId)
    .input('EntryType', sql.NVarChar(60), 'CHARGEBACK')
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

const chargebackService = {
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
      if (String(original.TransactionType).toUpperCase() !== 'PAYIN') throw httpError('Chargeback is allowed only for pay-in transactions')
      if (payload.clientId && Number(payload.clientId) !== Number(original.ClientId)) throw httpError('Chargeback client does not match original transaction')

      const amount = Number(payload.amount || original.Amount || 0)
      if (amount <= 0) throw httpError('Chargeback amount must be greater than zero')
      if (amount > Number(original.Amount || 0)) throw httpError('Chargeback amount cannot exceed original transaction amount')

      const feeCalculation = await feeCalculationService.calculate({
        clientId: original.ClientId,
        gatewayId: original.GatewayId,
        amount,
        transactionType: 'CHARGEBACK',
        currency: original.Currency,
        trafficType: original.TrafficType,
      })
      const chargebackFee = Number(payload.chargebackFee ?? feeCalculation.clientFeeAmount ?? 0)
      const playerId = payload.playerId || original.PlayerId
      const status = payload.status || CHARGEBACK_STATUS.ACCEPTED

      const chargebackResult = await new sql.Request(dbTransaction)
        .input('OriginalTransactionId', sql.BigInt, original.Id)
        .input('ClientId', sql.BigInt, original.ClientId)
        .input('PlayerId', sql.NVarChar(150), playerId)
        .input('Amount', sql.Decimal(18, 2), amount)
        .input('ChargebackFee', sql.Decimal(18, 2), chargebackFee)
        .input('Reason', sql.NVarChar(1000), payload.reason || null)
        .input('Status', sql.NVarChar(40), status)
        .input('Source', sql.NVarChar(40), payload.source || 'MANUAL')
        .input('CreatedBy', sql.BigInt, adminId || payload.createdBy || null)
        .query(`
          INSERT INTO dbo.ChargebackTransaction (
            OriginalTransactionId,
            ClientId,
            PlayerId,
            Amount,
            ChargebackFee,
            Reason,
            Status,
            Source,
            CreatedBy
          )
          OUTPUT INSERTED.*
          VALUES (
            @OriginalTransactionId,
            @ClientId,
            @PlayerId,
            @Amount,
            @ChargebackFee,
            @Reason,
            @Status,
            @Source,
            @CreatedBy
          );
        `)
      const chargeback = chargebackResult.recordset[0]

      await new sql.Request(dbTransaction)
        .input('Id', sql.BigInt, original.Id)
        .input('Status', sql.NVarChar(40), PAYMENT_TRANSACTION_STATUS.CHARGEBACK)
        .query(`
          UPDATE dbo.PaymentTransaction
          SET Status = @Status,
              UpdatedAt = SYSUTCDATETIME()
          WHERE Id = @Id;
        `)

      const ledgerEntry = await insertLedgerDebit(dbTransaction, {
        clientId: original.ClientId,
        referenceId: chargeback.Id,
        currency: original.Currency,
        amount,
        feeAmount: chargebackFee,
        gatewayId: original.GatewayId,
        gatewayTransactionId: original.GatewayTransactionId,
        remarks: `Chargeback:${chargeback.Id}`,
        createdBy: adminId || payload.createdBy || null,
      })

      await dbTransaction.commit()

      const riskProfile = await riskProfileService.recordChargeback({
        clientId: original.ClientId,
        playerId,
      })

      let callbackLog = null
      if (original.CallbackUrl) {
        callbackLog = await clientCallbackLogService.createAndDispatch({
          clientId: original.ClientId,
          transactionId: original.Id,
          referenceType: 'CHARGEBACK',
          referenceId: chargeback.Id,
          callbackUrl: original.CallbackUrl,
          payload: {
            type: 'CHARGEBACK',
            chargebackId: chargeback.Id,
            internalTransactionId: original.InternalTransactionId,
            gatewayTransactionId: original.GatewayTransactionId,
            amount,
            chargebackFee,
            status,
            riskLevel: riskProfile?.RiskLevel || null,
          },
        })
      }

      return {
        ...chargeback,
        LedgerEntryId: ledgerEntry?.Id || null,
        RiskProfileId: riskProfile?.Id || null,
        RiskLevel: riskProfile?.RiskLevel || null,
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
        cb.*,
        c.CompanyName
      FROM dbo.ChargebackTransaction cb
      INNER JOIN dbo.Clients c ON c.Id = cb.ClientId
      ORDER BY cb.CreatedAt DESC, cb.Id DESC;
    `)
    return result.recordset
  },
}

module.exports = { chargebackService }
