const { sql, getPool } = require('../../config/database')

function badRequest(message) {
  const error = new Error(message)
  error.statusCode = 400
  return error
}

const clientGatewayRepository = {
  async options() {
    const pool = await getPool()
    const [clients, gateways] = await Promise.all([
      pool.request().query(`
        SELECT Id, CompanyName, Status
        FROM dbo.Clients
        ORDER BY CompanyName ASC, Id ASC;
      `),
      pool.request().query(`
        SELECT Id, Name, Code, IsActive
        FROM dbo.GatewayProvider
        ORDER BY Priority ASC, Name ASC, Id ASC;
      `),
    ])

    return {
      clients: clients.recordset,
      gateways: gateways.recordset,
    }
  },

  async list() {
    const pool = await getPool()
    const result = await pool.request().query(`
      SELECT
        cfg.*,
        c.CompanyName,
        gp.Name AS GatewayName,
        gp.Code AS GatewayCode
      FROM dbo.ClientGatewayConfig cfg
      INNER JOIN dbo.Clients c ON c.Id = cfg.ClientId
      INNER JOIN dbo.GatewayProvider gp ON gp.Id = cfg.GatewayId
      ORDER BY cfg.CreatedAt DESC, cfg.Id DESC;
    `)
    return result.recordset
  },

  async create(payload) {
    const pool = await getPool()
    const validation = await pool
      .request()
      .input('ClientId', sql.BigInt, payload.clientId)
      .input('GatewayId', sql.BigInt, payload.gatewayId)
      .query(`
        SELECT
          CASE WHEN EXISTS (SELECT 1 FROM dbo.Clients WHERE Id = @ClientId) THEN 1 ELSE 0 END AS ClientExists,
          CASE WHEN EXISTS (SELECT 1 FROM dbo.GatewayProvider WHERE Id = @GatewayId) THEN 1 ELSE 0 END AS GatewayExists;
      `)
    const exists = validation.recordset[0]

    if (!exists?.ClientExists) throw badRequest('Selected client does not exist')
    if (!exists?.GatewayExists) throw badRequest('Selected gateway does not exist')

    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, payload.clientId)
      .input('GatewayId', sql.BigInt, payload.gatewayId)
      .input('IsPayinEnabled', sql.Bit, payload.isPayinEnabled ?? true)
      .input('IsPayoutEnabled', sql.Bit, payload.isPayoutEnabled ?? true)
      .input('IsSettlementEnabled', sql.Bit, payload.isSettlementEnabled ?? true)
      .input('PayinFeePercent', sql.Decimal(9, 4), payload.payinFeePercent ?? 0)
      .input('PayoutFeePercent', sql.Decimal(9, 4), payload.payoutFeePercent ?? 0)
      .input('SettlementFeePercent', sql.Decimal(9, 4), payload.settlementFeePercent ?? 0)
      .input('RefundFee', sql.Decimal(18, 2), payload.refundFee ?? 0)
      .input('ChargebackFee', sql.Decimal(18, 2), payload.chargebackFee ?? 0)
      .input('UsdtSettlementFeePercent', sql.Decimal(9, 4), payload.usdtSettlementFeePercent ?? 0)
      .input('IsActive', sql.Bit, payload.isActive ?? true)
      .query(`
        INSERT INTO dbo.ClientGatewayConfig (
          ClientId,
          GatewayId,
          IsPayinEnabled,
          IsPayoutEnabled,
          IsSettlementEnabled,
          PayinFeePercent,
          PayoutFeePercent,
          SettlementFeePercent,
          RefundFee,
          ChargebackFee,
          UsdtSettlementFeePercent,
          IsActive
        )
        OUTPUT INSERTED.*
        VALUES (
          @ClientId,
          @GatewayId,
          @IsPayinEnabled,
          @IsPayoutEnabled,
          @IsSettlementEnabled,
          @PayinFeePercent,
          @PayoutFeePercent,
          @SettlementFeePercent,
          @RefundFee,
          @ChargebackFee,
          @UsdtSettlementFeePercent,
          @IsActive
        );
      `)
    return result.recordset[0]
  },

  async update(id, payload) {
    const pool = await getPool()
    const currentResult = await pool.request().input('Id', sql.BigInt, id).query('SELECT TOP 1 * FROM dbo.ClientGatewayConfig WHERE Id = @Id;')
    const current = currentResult.recordset[0]
    if (!current) return null

    const result = await pool
      .request()
      .input('Id', sql.BigInt, id)
      .input('IsPayinEnabled', sql.Bit, payload.isPayinEnabled ?? current.IsPayinEnabled)
      .input('IsPayoutEnabled', sql.Bit, payload.isPayoutEnabled ?? current.IsPayoutEnabled)
      .input('IsSettlementEnabled', sql.Bit, payload.isSettlementEnabled ?? current.IsSettlementEnabled)
      .input('PayinFeePercent', sql.Decimal(9, 4), payload.payinFeePercent ?? current.PayinFeePercent)
      .input('PayoutFeePercent', sql.Decimal(9, 4), payload.payoutFeePercent ?? current.PayoutFeePercent)
      .input('SettlementFeePercent', sql.Decimal(9, 4), payload.settlementFeePercent ?? current.SettlementFeePercent)
      .input('RefundFee', sql.Decimal(18, 2), payload.refundFee ?? current.RefundFee)
      .input('ChargebackFee', sql.Decimal(18, 2), payload.chargebackFee ?? current.ChargebackFee)
      .input('UsdtSettlementFeePercent', sql.Decimal(9, 4), payload.usdtSettlementFeePercent ?? current.UsdtSettlementFeePercent)
      .input('IsActive', sql.Bit, payload.isActive ?? current.IsActive)
      .query(`
        UPDATE dbo.ClientGatewayConfig
        SET IsPayinEnabled = @IsPayinEnabled,
            IsPayoutEnabled = @IsPayoutEnabled,
            IsSettlementEnabled = @IsSettlementEnabled,
            PayinFeePercent = @PayinFeePercent,
            PayoutFeePercent = @PayoutFeePercent,
            SettlementFeePercent = @SettlementFeePercent,
            RefundFee = @RefundFee,
            ChargebackFee = @ChargebackFee,
            UsdtSettlementFeePercent = @UsdtSettlementFeePercent,
            IsActive = @IsActive,
            UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.*
        WHERE Id = @Id;
      `)
    return result.recordset[0] || null
  },
}

module.exports = { clientGatewayRepository }
