const { sql, getPool } = require('../../config/database')
const { LEDGER_DIRECTION, USDT_CONVERSION_STATUS } = require('../../constants/status.constants')
const { success } = require('../../utils/apiResponse')
const { usdtInrConversionService } = require('./usdtInrConversion.service')

function httpError(message, statusCode = 400) {
  const error = new Error(message)
  error.statusCode = statusCode
  return error
}

async function insertConversionLedger(transaction, conversion, adminId = null) {
  if (!conversion.ClientId) return null

  const existingResult = await new sql.Request(transaction)
    .input('ReferenceType', sql.NVarChar(50), 'USDT_CONVERSION')
    .input('ReferenceId', sql.BigInt, conversion.Id)
    .input('EntryType', sql.NVarChar(60), 'USDT_TO_INR')
    .query(`
      SELECT TOP 1 *
      FROM dbo.ClientLedger WITH (UPDLOCK, HOLDLOCK)
      WHERE ReferenceType = @ReferenceType
        AND ReferenceId = @ReferenceId
        AND EntryType = @EntryType;
    `)
  if (existingResult.recordset[0]) return existingResult.recordset[0]

  const balanceResult = await new sql.Request(transaction)
    .input('ClientId', sql.BigInt, conversion.ClientId)
    .input('Currency', sql.NVarChar(20), 'INR')
    .query(`
      SELECT TOP 1 BalanceAfter
      FROM dbo.ClientLedger WITH (UPDLOCK, HOLDLOCK)
      WHERE ClientId = @ClientId
        AND Currency = @Currency
      ORDER BY CreatedAt DESC, Id DESC;
    `)

  const balanceBefore = Number(balanceResult.recordset[0]?.BalanceAfter ?? 0)
  const netAmount = Number(conversion.NetINR || 0)
  const balanceAfter = balanceBefore + netAmount

  const ledgerResult = await new sql.Request(transaction)
    .input('ClientId', sql.BigInt, conversion.ClientId)
    .input('ReferenceType', sql.NVarChar(50), 'USDT_CONVERSION')
    .input('ReferenceId', sql.BigInt, conversion.Id)
    .input('EntryType', sql.NVarChar(60), 'USDT_TO_INR')
    .input('Direction', sql.NVarChar(20), LEDGER_DIRECTION.CREDIT)
    .input('Currency', sql.NVarChar(20), 'INR')
    .input('GrossAmount', sql.Decimal(18, 2), conversion.GrossINR)
    .input('FeeAmount', sql.Decimal(18, 2), conversion.ConversionFee)
    .input('NetAmount', sql.Decimal(18, 2), netAmount)
    .input('BalanceBefore', sql.Decimal(18, 2), balanceBefore)
    .input('BalanceAfter', sql.Decimal(18, 2), balanceAfter)
    .input('Remarks', sql.NVarChar(1000), `USDT:${conversion.USDTAmount}; Rate:${conversion.INRRate}; TxHash:${conversion.TxHash || ''}`)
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

const usdtController = {
  async listConversions(req, res) {
    const pool = await getPool()
    const result = await pool.request().query(`
      SELECT
        uc.*,
        c.CompanyName
      FROM dbo.UsdtInrConversion uc
      LEFT JOIN dbo.Clients c ON c.Id = uc.ClientId
      ORDER BY uc.CreatedAt DESC, uc.Id DESC;
    `)
    return success(res, result.recordset)
  },

  async createConversion(req, res) {
    if (!Number(req.body.usdtAmount) || Number(req.body.usdtAmount) <= 0) throw httpError('USDT amount must be greater than zero')
    if (!Number(req.body.inrRate) || Number(req.body.inrRate) <= 0) throw httpError('INR rate must be greater than zero')

    const calculation = usdtInrConversionService.calculate({
      usdtAmount: req.body.usdtAmount,
      inrRate: req.body.inrRate,
      conversionFee: req.body.conversionFee,
    })

    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, req.body.clientId || null)
      .input('USDTAmount', sql.Decimal(18, 8), req.body.usdtAmount)
      .input('INRRate', sql.Decimal(18, 6), req.body.inrRate)
      .input('GrossINR', sql.Decimal(18, 2), calculation.grossInr)
      .input('ConversionFee', sql.Decimal(18, 2), calculation.conversionFee)
      .input('NetINR', sql.Decimal(18, 2), calculation.netInr)
      .input('Status', sql.NVarChar(40), req.body.status || USDT_CONVERSION_STATUS.PENDING)
      .input('TxHash', sql.NVarChar(300), req.body.txHash || null)
      .input('Remarks', sql.NVarChar(1000), req.body.remarks || null)
      .input('CreatedBy', sql.BigInt, req.admin?.id || req.body.createdBy || 1)
      .query(`
        INSERT INTO dbo.UsdtInrConversion (
          ClientId,
          USDTAmount,
          INRRate,
          GrossINR,
          ConversionFee,
          NetINR,
          Status,
          TxHash,
          Remarks,
          CreatedBy
        )
        OUTPUT INSERTED.*
        VALUES (
          @ClientId,
          @USDTAmount,
          @INRRate,
          @GrossINR,
          @ConversionFee,
          @NetINR,
          @Status,
          @TxHash,
          @Remarks,
          @CreatedBy
        );
      `)

    return success(res, result.recordset[0], 'USDT conversion created', 201)
  },

  async approveConversion(req, res) {
    const pool = await getPool()
    const transaction = new sql.Transaction(pool)

    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)

    try {
      const updateResult = await new sql.Request(transaction)
        .input('Id', sql.BigInt, req.params.id)
        .input('Status', sql.NVarChar(40), USDT_CONVERSION_STATUS.APPROVED)
        .input('ApprovedBy', sql.BigInt, req.admin?.id || null)
        .input('TxHash', sql.NVarChar(300), req.body?.txHash || null)
        .input('Remarks', sql.NVarChar(1000), req.body?.remarks || null)
        .query(`
          UPDATE dbo.UsdtInrConversion
          SET Status = @Status,
              ApprovedBy = COALESCE(@ApprovedBy, ApprovedBy),
              ApprovedAt = COALESCE(ApprovedAt, SYSUTCDATETIME()),
              TxHash = COALESCE(@TxHash, TxHash),
              Remarks = COALESCE(@Remarks, Remarks)
          OUTPUT INSERTED.*
          WHERE Id = @Id;
        `)

      const conversion = updateResult.recordset[0]
      if (!conversion) throw httpError('USDT conversion not found', 404)

      const ledgerEntry = await insertConversionLedger(transaction, conversion, req.admin?.id)

      await transaction.commit()
      return success(res, { ...conversion, LedgerEntryId: ledgerEntry?.Id || null }, 'USDT conversion approved')
    } catch (error) {
      await transaction.rollback()
      throw error
    }
  },

  async rejectConversion(req, res) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('Id', sql.BigInt, req.params.id)
      .input('Status', sql.NVarChar(40), USDT_CONVERSION_STATUS.REJECTED)
      .input('Remarks', sql.NVarChar(1000), req.body?.remarks || null)
      .query(`
        UPDATE dbo.UsdtInrConversion
        SET Status = @Status,
            Remarks = COALESCE(@Remarks, Remarks)
        OUTPUT INSERTED.*
        WHERE Id = @Id;
      `)
    const conversion = result.recordset[0]
    if (!conversion) throw httpError('USDT conversion not found', 404)
    return success(res, conversion, 'USDT conversion rejected')
  },
}

module.exports = { usdtController }
