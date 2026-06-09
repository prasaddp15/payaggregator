const { sql, getPool } = require('../../config/database')
const { LEDGER_DIRECTION } = require('../../constants/status.constants')

const ledgerRepository = {
  async listByClient(clientId) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, clientId)
      .query('SELECT TOP 200 * FROM dbo.ClientLedger WHERE ClientId = @ClientId ORDER BY CreatedAt DESC, Id DESC')
    return result.recordset
  },

  async getLatestBalance(clientId, currency = 'INR') {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, clientId)
      .input('Currency', sql.NVarChar(20), currency)
      .query(`
        SELECT TOP 1 BalanceAfter
        FROM dbo.ClientLedger
        WHERE ClientId = @ClientId
          AND Currency = @Currency
        ORDER BY CreatedAt DESC, Id DESC;
      `)
    return result.recordset[0]?.BalanceAfter ?? 0
  },

  async create(entry) {
    const pool = await getPool()
    const transaction = new sql.Transaction(pool)

    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)

    try {
      const currency = entry.currency || 'INR'
      const balanceResult = await new sql.Request(transaction)
        .input('ClientId', sql.BigInt, entry.clientId)
        .input('Currency', sql.NVarChar(20), currency)
        .query(`
          SELECT TOP 1 BalanceAfter
          FROM dbo.ClientLedger WITH (UPDLOCK, HOLDLOCK)
          WHERE ClientId = @ClientId
            AND Currency = @Currency
          ORDER BY CreatedAt DESC, Id DESC;
        `)

      const balanceBefore = Number(balanceResult.recordset[0]?.BalanceAfter ?? 0)
      const direction = entry.direction
      const netAmount = Number(entry.netAmount ?? entry.grossAmount ?? 0)
      const balanceAfter = direction === LEDGER_DIRECTION.CREDIT ? balanceBefore + netAmount : balanceBefore - netAmount

      const result = await new sql.Request(transaction)
        .input('ClientId', sql.BigInt, entry.clientId)
        .input('ReferenceType', sql.NVarChar(50), entry.referenceType)
        .input('ReferenceId', sql.BigInt, entry.referenceId)
        .input('EntryType', sql.NVarChar(60), entry.entryType)
        .input('Direction', sql.NVarChar(20), direction)
        .input('Currency', sql.NVarChar(20), currency)
        .input('GrossAmount', sql.Decimal(18, 2), entry.grossAmount ?? 0)
        .input('FeeAmount', sql.Decimal(18, 2), entry.feeAmount ?? 0)
        .input('NetAmount', sql.Decimal(18, 2), netAmount)
        .input('BalanceBefore', sql.Decimal(18, 2), balanceBefore)
        .input('BalanceAfter', sql.Decimal(18, 2), balanceAfter)
        .input('GatewayId', sql.BigInt, entry.gatewayId || null)
        .input('GatewayTransactionId', sql.NVarChar(200), entry.gatewayTransactionId || null)
        .input('Remarks', sql.NVarChar(1000), entry.remarks || null)
        .input('CreatedBy', sql.BigInt, entry.createdBy || null)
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

      await transaction.commit()
      return result.recordset[0]
    } catch (error) {
      await transaction.rollback()
      throw error
    }
  },
}

module.exports = { ledgerRepository }
