const { sql, getPool } = require('../../config/database')

const feeRepository = {
  async listGatewayFees() {
    const pool = await getPool()
    const result = await pool.request().query(`
      SELECT * FROM dbo.GatewayFeeConfig
      WHERE IsActive = 1
      ORDER BY GatewayId, TransactionType, Currency;
    `)
    return result.recordset
  },

  async createGatewayFee(payload) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('GatewayId', sql.BigInt, payload.gatewayId)
      .input('TransactionType', sql.NVarChar(30), payload.transactionType)
      .input('Currency', sql.NVarChar(20), payload.currency || 'INR')
      .input('TrafficType', sql.NVarChar(30), payload.trafficType || null)
      .input('FeePercent', sql.Decimal(9, 4), payload.feePercent ?? 0)
      .input('FixedFee', sql.Decimal(18, 2), payload.fixedFee ?? 0)
      .input('IsActive', sql.Bit, payload.isActive ?? true)
      .query(`
        INSERT INTO dbo.GatewayFeeConfig (
          GatewayId,
          TransactionType,
          Currency,
          TrafficType,
          FeePercent,
          FixedFee,
          IsActive
        )
        OUTPUT INSERTED.*
        VALUES (
          @GatewayId,
          @TransactionType,
          @Currency,
          @TrafficType,
          @FeePercent,
          @FixedFee,
          @IsActive
        );
      `)
    return result.recordset[0]
  },

  async updateGatewayFee(id, payload) {
    const pool = await getPool()
    const currentResult = await pool.request().input('Id', sql.BigInt, id).query('SELECT TOP 1 * FROM dbo.GatewayFeeConfig WHERE Id = @Id;')
    const current = currentResult.recordset[0]
    if (!current) return null

    const result = await pool
      .request()
      .input('Id', sql.BigInt, id)
      .input('TransactionType', sql.NVarChar(30), payload.transactionType ?? current.TransactionType)
      .input('Currency', sql.NVarChar(20), payload.currency ?? current.Currency)
      .input('TrafficType', sql.NVarChar(30), payload.trafficType ?? current.TrafficType)
      .input('FeePercent', sql.Decimal(9, 4), payload.feePercent ?? current.FeePercent)
      .input('FixedFee', sql.Decimal(18, 2), payload.fixedFee ?? current.FixedFee)
      .input('IsActive', sql.Bit, payload.isActive ?? current.IsActive)
      .query(`
        UPDATE dbo.GatewayFeeConfig
        SET TransactionType = @TransactionType,
            Currency = @Currency,
            TrafficType = @TrafficType,
            FeePercent = @FeePercent,
            FixedFee = @FixedFee,
            IsActive = @IsActive,
            UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.*
        WHERE Id = @Id;
      `)
    return result.recordset[0] || null
  },

  async findGatewayFee({ gatewayId, transactionType, currency, trafficType }) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('GatewayId', sql.BigInt, gatewayId)
      .input('TransactionType', sql.NVarChar(30), transactionType)
      .input('Currency', sql.NVarChar(20), currency)
      .input('TrafficType', sql.NVarChar(30), trafficType || null)
      .query(`
        SELECT TOP 1 *
        FROM dbo.GatewayFeeConfig
        WHERE GatewayId = @GatewayId
          AND TransactionType = @TransactionType
          AND Currency = @Currency
          AND IsActive = 1
          AND (
            TrafficType = @TrafficType
            OR TrafficType IS NULL
          )
        ORDER BY
          CASE WHEN TrafficType = @TrafficType THEN 0 ELSE 1 END,
          Id DESC;
      `)
    return result.recordset[0] || null
  },

  async findClientGatewayConfig({ clientId, gatewayId }) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, clientId)
      .input('GatewayId', sql.BigInt, gatewayId)
      .query(`
        SELECT TOP 1 *
        FROM dbo.ClientGatewayConfig
        WHERE ClientId = @ClientId
          AND GatewayId = @GatewayId
          AND IsActive = 1
        ORDER BY Id DESC;
      `)
    return result.recordset[0] || null
  },
}

module.exports = { feeRepository }
