const { sql, getPool } = require('../../config/database')
const { LEDGER_DIRECTION, SETTLEMENT_STATUS } = require('../../constants/status.constants')
const { feeCalculationService } = require('../fee/feeCalculation.service')
const { ledgerService } = require('../ledger/ledger.service')
const { usdtSettlementService } = require('../usdt/usdtSettlement.service')

const usdtNetworks = new Set(['TRC20', 'ERC20', 'BEP20'])

function httpError(message, statusCode = 400) {
  const error = new Error(message)
  error.statusCode = statusCode
  return error
}

function normalizeCurrency(value, fallback = 'INR') {
  return String(value || fallback).trim().toUpperCase()
}

function mapSettlement(row) {
  if (!row) return null
  return {
    ...row,
    receiptUrl: row.PaymentProofUrl || null,
  }
}

async function insertSettlementLedger(transaction, settlement, adminId = null) {
  const existingResult = await new sql.Request(transaction)
    .input('ReferenceType', sql.NVarChar(50), 'SETTLEMENT')
    .input('ReferenceId', sql.BigInt, settlement.Id)
    .input('EntryType', sql.NVarChar(60), 'SETTLEMENT_PAID')
    .query(`
      SELECT TOP 1 *
      FROM dbo.ClientLedger WITH (UPDLOCK, HOLDLOCK)
      WHERE ReferenceType = @ReferenceType
        AND ReferenceId = @ReferenceId
        AND EntryType = @EntryType;
    `)

  if (existingResult.recordset[0]) return existingResult.recordset[0]

  const balanceResult = await new sql.Request(transaction)
    .input('ClientId', sql.BigInt, settlement.ClientId)
    .input('Currency', sql.NVarChar(20), settlement.Currency)
    .query(`
      SELECT TOP 1 BalanceAfter
      FROM dbo.ClientLedger WITH (UPDLOCK, HOLDLOCK)
      WHERE ClientId = @ClientId
        AND Currency = @Currency
      ORDER BY CreatedAt DESC, Id DESC;
    `)

  const balanceBefore = Number(balanceResult.recordset[0]?.BalanceAfter ?? 0)
  const debitAmount = Number(settlement.RequestedAmount || 0)
  const balanceAfter = balanceBefore - debitAmount

  const ledgerResult = await new sql.Request(transaction)
    .input('ClientId', sql.BigInt, settlement.ClientId)
    .input('ReferenceType', sql.NVarChar(50), 'SETTLEMENT')
    .input('ReferenceId', sql.BigInt, settlement.Id)
    .input('EntryType', sql.NVarChar(60), 'SETTLEMENT_PAID')
    .input('Direction', sql.NVarChar(20), LEDGER_DIRECTION.DEBIT)
    .input('Currency', sql.NVarChar(20), settlement.Currency)
    .input('GrossAmount', sql.Decimal(18, 2), settlement.GrossSettlementAmount)
    .input('FeeAmount', sql.Decimal(18, 2), settlement.FeeAmount)
    .input('NetAmount', sql.Decimal(18, 2), debitAmount)
    .input('BalanceBefore', sql.Decimal(18, 2), balanceBefore)
    .input('BalanceAfter', sql.Decimal(18, 2), balanceAfter)
    .input('Remarks', sql.NVarChar(1000), `Settlement:${settlement.Id}; NetPayable:${settlement.NetSettlementAmount}`)
    .input('CreatedBy', sql.BigInt, adminId || null)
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
        @Remarks,
        @CreatedBy
      );
    `)

  return ledgerResult.recordset[0]
}

const settlementService = {
  async getBalance(clientId) {
    return ledgerService.getClientBalance(clientId)
  },

  async request(payload, clientAuth = {}) {
    const clientId = Number(clientAuth.clientId || payload.clientId)
    const requestedAmount = Number(payload.requestedAmount)
    const currency = normalizeCurrency(payload.currency, 'INR')
    const settlementCurrency = normalizeCurrency(payload.settlementCurrency, currency)

    if (!clientId) throw httpError('ClientId is required')
    if (!requestedAmount || requestedAmount <= 0) throw httpError('Requested amount must be greater than zero')
    if (!['INR', 'USDT'].includes(settlementCurrency)) throw httpError('Settlement currency must be INR or USDT')

    const balance = await ledgerService.getClientBalance(clientId)
    const availableBalance = Number(balance.balances.find((item) => item.currency === currency)?.availableBalance || 0)
    if (availableBalance < requestedAmount) {
      throw httpError(`Insufficient ${currency} balance for settlement. Available ${availableBalance}, requested ${requestedAmount}`, 422)
    }

    const fee = await feeCalculationService.calculate({
      clientId,
      amount: requestedAmount,
      transactionType: 'SETTLEMENT',
      currency,
      taxAmount: payload.taxAmount || 0,
    })
    const feeAmount = Number(payload.feeAmount ?? fee.clientFeeAmount ?? 0)
    const netSettlementAmount = Number((requestedAmount - feeAmount).toFixed(2))

    let usdt = {
      usdtAmount: null,
      networkFee: null,
      finalUsdtPayable: null,
    }
    let usdtNetwork = null
    let usdtWalletAddress = null
    let conversionRate = null

    if (settlementCurrency === 'USDT') {
      usdtNetwork = String(payload.usdtNetwork || '').trim().toUpperCase()
      usdtWalletAddress = String(payload.usdtWalletAddress || '').trim()
      conversionRate = Number(payload.conversionRate || 0)

      if (!usdtNetworks.has(usdtNetwork)) throw httpError('USDT network must be TRC20, ERC20, or BEP20')
      if (!usdtWalletAddress || usdtWalletAddress.length < 20) throw httpError('Valid USDT wallet address is required')
      if (!conversionRate || conversionRate <= 0) throw httpError('Conversion rate is required for USDT settlement')

      usdt = usdtSettlementService.calculatePayable({
        requestedAmount: netSettlementAmount,
        conversionRate,
        networkFee: payload.networkFee || 0,
      })

      if (usdt.finalUsdtPayable <= 0) {
        throw httpError('Final USDT payable must be greater than zero after network fee')
      }
    }

    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, clientId)
      .input('RequestedAmount', sql.Decimal(18, 2), requestedAmount)
      .input('Currency', sql.NVarChar(20), currency)
      .input('SettlementCurrency', sql.NVarChar(20), settlementCurrency)
      .input('USDTNetwork', sql.NVarChar(30), usdtNetwork)
      .input('USDTWalletAddress', sql.NVarChar(300), usdtWalletAddress)
      .input('ConversionRate', sql.Decimal(18, 6), conversionRate)
      .input('GrossSettlementAmount', sql.Decimal(18, 2), requestedAmount)
      .input('FeeAmount', sql.Decimal(18, 2), feeAmount)
      .input('NetSettlementAmount', sql.Decimal(18, 2), netSettlementAmount)
      .input('USDTAmount', sql.Decimal(18, 8), usdt.usdtAmount)
      .input('NetworkFee', sql.Decimal(18, 8), usdt.networkFee)
      .input('FinalUSDTPayable', sql.Decimal(18, 8), usdt.finalUsdtPayable)
      .input('Status', sql.NVarChar(40), SETTLEMENT_STATUS.REQUESTED)
      .input('CreatedBy', sql.BigInt, clientAuth.userId || payload.createdBy || null)
      .query(`
        INSERT INTO dbo.ClientSettlementRequest (
          ClientId,
          RequestedAmount,
          Currency,
          SettlementCurrency,
          USDTNetwork,
          USDTWalletAddress,
          ConversionRate,
          GrossSettlementAmount,
          FeeAmount,
          NetSettlementAmount,
          USDTAmount,
          NetworkFee,
          FinalUSDTPayable,
          Status,
          CreatedBy
        )
        OUTPUT INSERTED.*
        VALUES (
          @ClientId,
          @RequestedAmount,
          @Currency,
          @SettlementCurrency,
          @USDTNetwork,
          @USDTWalletAddress,
          @ConversionRate,
          @GrossSettlementAmount,
          @FeeAmount,
          @NetSettlementAmount,
          @USDTAmount,
          @NetworkFee,
          @FinalUSDTPayable,
          @Status,
          @CreatedBy
        );
      `)

    return mapSettlement(result.recordset[0])
  },

  async getStatus(settlementId, clientId = null) {
    const pool = await getPool()
    const request = pool.request().input('Id', sql.BigInt, settlementId)
    if (clientId) request.input('ClientId', sql.BigInt, clientId)

    const result = await request.query(`
      SELECT TOP 1
        csr.*,
        c.CompanyName
      FROM dbo.ClientSettlementRequest csr
      INNER JOIN dbo.Clients c ON c.Id = csr.ClientId
      WHERE csr.Id = @Id
        ${clientId ? 'AND csr.ClientId = @ClientId' : ''};
    `)
    const settlement = result.recordset[0]
    if (!settlement) throw httpError('Settlement not found', 404)
    return mapSettlement(settlement)
  },

  async history(clientId) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, clientId)
      .query(`
        SELECT *
        FROM dbo.ClientSettlementRequest
        WHERE ClientId = @ClientId
        ORDER BY RequestedAt DESC, Id DESC;
      `)
    return result.recordset.map(mapSettlement)
  },

  async adminList() {
    const pool = await getPool()
    const result = await pool.request().query(`
      SELECT
        csr.*,
        c.CompanyName
      FROM dbo.ClientSettlementRequest csr
      INNER JOIN dbo.Clients c ON c.Id = csr.ClientId
      ORDER BY csr.RequestedAt DESC, csr.Id DESC;
    `)
    return result.recordset.map(mapSettlement)
  },

  async transition(settlementId, status, adminId = null, payload = {}) {
    const pool = await getPool()
    const transaction = new sql.Transaction(pool)

    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)

    try {
      const currentResult = await new sql.Request(transaction)
        .input('Id', sql.BigInt, settlementId)
        .query(`
          SELECT TOP 1 *
          FROM dbo.ClientSettlementRequest WITH (UPDLOCK, HOLDLOCK)
          WHERE Id = @Id;
        `)
      const current = currentResult.recordset[0]
      if (!current) throw httpError('Settlement not found', 404)

      if (status === SETTLEMENT_STATUS.PAID) {
        const balance = await new sql.Request(transaction)
          .input('ClientId', sql.BigInt, current.ClientId)
          .input('Currency', sql.NVarChar(20), current.Currency)
          .query(`
            SELECT TOP 1 BalanceAfter
            FROM dbo.ClientLedger WITH (UPDLOCK, HOLDLOCK)
            WHERE ClientId = @ClientId
              AND Currency = @Currency
            ORDER BY CreatedAt DESC, Id DESC;
          `)
        const availableBalance = Number(balance.recordset[0]?.BalanceAfter ?? 0)
        if (availableBalance < Number(current.RequestedAmount || 0)) {
          throw httpError(`Insufficient ${current.Currency} balance to mark settlement paid`, 422)
        }
      }

      const updateResult = await new sql.Request(transaction)
        .input('Id', sql.BigInt, settlementId)
        .input('Status', sql.NVarChar(40), status)
        .input('ApprovedBy', sql.BigInt, adminId || null)
        .input('AdminRemarks', sql.NVarChar(1000), payload.adminRemarks || null)
        .query(`
          UPDATE dbo.ClientSettlementRequest
          SET Status = @Status,
              AdminRemarks = COALESCE(@AdminRemarks, AdminRemarks),
              ApprovedBy = CASE WHEN @Status IN ('Approved', 'Paid') THEN COALESCE(@ApprovedBy, ApprovedBy) ELSE ApprovedBy END,
              ApprovedAt = CASE WHEN @Status = 'Approved' AND ApprovedAt IS NULL THEN SYSUTCDATETIME() ELSE ApprovedAt END,
              PaidAt = CASE WHEN @Status = 'Paid' AND PaidAt IS NULL THEN SYSUTCDATETIME() ELSE PaidAt END
          OUTPUT INSERTED.*
          WHERE Id = @Id;
        `)
      const updated = updateResult.recordset[0]

      let ledgerEntry = null
      if (status === SETTLEMENT_STATUS.PAID) {
        ledgerEntry = await insertSettlementLedger(transaction, updated, adminId)
      }

      await transaction.commit()

      return {
        ...mapSettlement(updated),
        LedgerEntryId: ledgerEntry?.Id || null,
      }
    } catch (error) {
      await transaction.rollback()
      throw error
    }
  },

  async receipt(settlementId, clientId = null) {
    const settlement = await this.getStatus(settlementId, clientId)
    return {
      settlementId: settlement.Id,
      status: settlement.Status,
      clientId: settlement.ClientId,
      requestedAmount: Number(settlement.RequestedAmount),
      settlementCurrency: settlement.SettlementCurrency,
      netSettlementAmount: Number(settlement.NetSettlementAmount),
      usdtAmount: settlement.USDTAmount === null ? null : Number(settlement.USDTAmount),
      finalUsdtPayable: settlement.FinalUSDTPayable === null ? null : Number(settlement.FinalUSDTPayable),
      paymentProofUrl: settlement.PaymentProofUrl,
      txHash: settlement.TxHash,
      receiptUrl: settlement.PaymentProofUrl,
    }
  },

  async proof(settlementId, payload) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('Id', sql.BigInt, settlementId)
      .input('PaymentProofUrl', sql.NVarChar(1000), payload.paymentProofUrl || null)
      .input('TxHash', sql.NVarChar(300), payload.txHash || null)
      .input('AdminRemarks', sql.NVarChar(1000), payload.adminRemarks || null)
      .query(`
        UPDATE dbo.ClientSettlementRequest
        SET PaymentProofUrl = COALESCE(@PaymentProofUrl, PaymentProofUrl),
            TxHash = COALESCE(@TxHash, TxHash),
            AdminRemarks = COALESCE(@AdminRemarks, AdminRemarks)
        OUTPUT INSERTED.*
        WHERE Id = @Id;
      `)

    const settlement = result.recordset[0]
    if (!settlement) throw httpError('Settlement not found', 404)
    return mapSettlement(settlement)
  },
}

module.exports = { settlementService }
