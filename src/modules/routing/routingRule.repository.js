const { sql, getPool } = require('../../config/database')

function badRequest(message) {
  const error = new Error(message)
  error.statusCode = 400
  return error
}

const routingRuleRepository = {
  async listActiveRules() {
    const pool = await getPool()
    const result = await pool.request().query(`
      SELECT * FROM dbo.GatewayRoutingRule
      WHERE IsActive = 1
      ORDER BY Priority ASC, Id DESC;
    `)
    return result.recordset
  },

  async list() {
    const pool = await getPool()
    const result = await pool.request().query(`
      SELECT
        rr.*,
        c.CompanyName,
        gp.Name AS GatewayName,
        gp.Code AS GatewayCode
      FROM dbo.GatewayRoutingRule rr
      INNER JOIN dbo.Clients c ON c.Id = rr.ClientId
      INNER JOIN dbo.GatewayProvider gp ON gp.Id = rr.GatewayId
      ORDER BY rr.Priority ASC, rr.Id DESC;
    `)
    return result.recordset
  },

  async findPlayerRiskContext({ clientId, playerId }) {
    if (!playerId) return null

    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, clientId)
      .input('PlayerId', sql.NVarChar(150), playerId)
      .query(`
        SELECT TOP 1
          RiskLevel,
          IsBlocked,
          ChargebackCount,
          RefundCount,
          SuccessfulDepositCount,
          FailedTransactionCount
        FROM dbo.PlayerRiskProfile
        WHERE ClientId = @ClientId
          AND PlayerId = @PlayerId;
      `)
    return result.recordset[0] || null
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
      .input('TransactionType', sql.NVarChar(30), payload.transactionType || 'PAYIN')
      .input('Currency', sql.NVarChar(20), payload.currency || 'INR')
      .input('TrafficType', sql.NVarChar(30), payload.trafficType || 'NORMAL')
      .input('MinAmount', sql.Decimal(18, 2), payload.minAmount ?? null)
      .input('MaxAmount', sql.Decimal(18, 2), payload.maxAmount ?? null)
      .input('Priority', sql.Int, payload.priority ?? 100)
      .input('IsFallbackAllowed', sql.Bit, payload.isFallbackAllowed ?? true)
      .input('IsActive', sql.Bit, payload.isActive ?? true)
      .query(`
        INSERT INTO dbo.GatewayRoutingRule (
          ClientId,
          GatewayId,
          TransactionType,
          Currency,
          TrafficType,
          MinAmount,
          MaxAmount,
          Priority,
          IsFallbackAllowed,
          IsActive
        )
        OUTPUT INSERTED.*
        VALUES (
          @ClientId,
          @GatewayId,
          @TransactionType,
          @Currency,
          @TrafficType,
          @MinAmount,
          @MaxAmount,
          @Priority,
          @IsFallbackAllowed,
          @IsActive
        );
      `)
    return result.recordset[0]
  },

  async update(id, payload) {
    const pool = await getPool()
    const currentResult = await pool.request().input('Id', sql.BigInt, id).query('SELECT TOP 1 * FROM dbo.GatewayRoutingRule WHERE Id = @Id;')
    const current = currentResult.recordset[0]
    if (!current) return null

    const result = await pool
      .request()
      .input('Id', sql.BigInt, id)
      .input('GatewayId', sql.BigInt, payload.gatewayId ?? current.GatewayId)
      .input('TransactionType', sql.NVarChar(30), payload.transactionType ?? current.TransactionType)
      .input('Currency', sql.NVarChar(20), payload.currency ?? current.Currency)
      .input('TrafficType', sql.NVarChar(30), payload.trafficType ?? current.TrafficType)
      .input('MinAmount', sql.Decimal(18, 2), payload.minAmount ?? current.MinAmount)
      .input('MaxAmount', sql.Decimal(18, 2), payload.maxAmount ?? current.MaxAmount)
      .input('Priority', sql.Int, payload.priority ?? current.Priority)
      .input('IsFallbackAllowed', sql.Bit, payload.isFallbackAllowed ?? current.IsFallbackAllowed)
      .input('IsActive', sql.Bit, payload.isActive ?? current.IsActive)
      .query(`
        UPDATE dbo.GatewayRoutingRule
        SET GatewayId = @GatewayId,
            TransactionType = @TransactionType,
            Currency = @Currency,
            TrafficType = @TrafficType,
            MinAmount = @MinAmount,
            MaxAmount = @MaxAmount,
            Priority = @Priority,
            IsFallbackAllowed = @IsFallbackAllowed,
            IsActive = @IsActive,
            UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.*
        WHERE Id = @Id;
      `)
    return result.recordset[0] || null
  },

  async deactivate(id) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('Id', sql.BigInt, id)
      .query(`
        UPDATE dbo.GatewayRoutingRule
        SET IsActive = 0,
            UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.*
        WHERE Id = @Id;
      `)
    return result.recordset[0] || null
  },

  async findEligible(context) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, context.clientId)
      .input('TransactionType', sql.NVarChar(30), context.transactionType)
      .input('Currency', sql.NVarChar(20), context.currency)
      .input('TrafficType', sql.NVarChar(30), context.trafficType)
      .input('Amount', sql.Decimal(18, 2), context.amount)
      .query(`
        SELECT TOP 1
          rr.Id AS RoutingRuleId,
          rr.Priority AS RoutingPriority,
          rr.IsFallbackAllowed,
          gp.Id AS GatewayId,
          gp.Name AS GatewayName,
          gp.Code AS GatewayCode,
          gp.Priority AS GatewayPriority,
          gp.BaseUrl,
          gp.SupportedCurrencies
        FROM dbo.GatewayRoutingRule rr
        INNER JOIN dbo.GatewayProvider gp ON gp.Id = rr.GatewayId
        WHERE rr.ClientId = @ClientId
          AND rr.TransactionType = @TransactionType
          AND rr.Currency = @Currency
          AND rr.TrafficType = @TrafficType
          AND rr.IsActive = 1
          AND gp.IsActive = 1
          AND (@Amount >= ISNULL(rr.MinAmount, @Amount))
          AND (@Amount <= ISNULL(rr.MaxAmount, @Amount))
          AND (@Amount >= ISNULL(gp.MinAmount, @Amount))
          AND (@Amount <= ISNULL(gp.MaxAmount, @Amount))
          AND (
            (@TransactionType = 'PAYIN' AND gp.SupportsPayin = 1)
            OR (@TransactionType = 'PAYOUT' AND gp.SupportsPayout = 1)
          )
        ORDER BY rr.Priority ASC, gp.Priority ASC, rr.Id DESC;
      `)
    return result.recordset[0] || null
  },

  async findDefaultEligible(context) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('TransactionType', sql.NVarChar(30), context.transactionType)
      .input('Currency', sql.NVarChar(20), context.currency)
      .input('Amount', sql.Decimal(18, 2), context.amount)
      .query(`
        SELECT TOP 1
          NULL AS RoutingRuleId,
          gp.Priority AS RoutingPriority,
          CAST(1 AS BIT) AS IsFallbackAllowed,
          gp.Id AS GatewayId,
          gp.Name AS GatewayName,
          gp.Code AS GatewayCode,
          gp.Priority AS GatewayPriority,
          gp.BaseUrl,
          gp.SupportedCurrencies
        FROM dbo.GatewayProvider gp
        WHERE gp.IsActive = 1
          AND CHARINDEX(@Currency, gp.SupportedCurrencies) > 0
          AND (@Amount >= ISNULL(gp.MinAmount, @Amount))
          AND (@Amount <= ISNULL(gp.MaxAmount, @Amount))
          AND (
            (@TransactionType = 'PAYIN' AND gp.SupportsPayin = 1)
            OR (@TransactionType = 'PAYOUT' AND gp.SupportsPayout = 1)
          )
        ORDER BY gp.Priority ASC, gp.Id DESC;
      `)
    return result.recordset[0] || null
  },

  async createDecisionLog(payload) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, payload.clientId)
      .input('PlayerId', sql.NVarChar(150), payload.playerId || null)
      .input('TransactionType', sql.NVarChar(30), payload.transactionType)
      .input('Currency', sql.NVarChar(20), payload.currency)
      .input('Amount', sql.Decimal(18, 2), payload.amount || 0)
      .input('RequestedTrafficType', sql.NVarChar(30), payload.requestedTrafficType || null)
      .input('DetectedTrafficType', sql.NVarChar(30), payload.detectedTrafficType)
      .input('RoutingRuleId', sql.BigInt, payload.routingRuleId || null)
      .input('GatewayId', sql.BigInt, payload.gatewayId || null)
      .input('GatewayCode', sql.NVarChar(50), payload.gatewayCode || null)
      .input('IsFallback', sql.Bit, payload.isFallback || false)
      .input('DecisionStatus', sql.NVarChar(40), payload.decisionStatus)
      .input('DecisionReason', sql.NVarChar(1000), payload.decisionReason || null)
      .query(`
        INSERT INTO dbo.GatewayRoutingDecisionLog (
          ClientId,
          PlayerId,
          TransactionType,
          Currency,
          Amount,
          RequestedTrafficType,
          DetectedTrafficType,
          RoutingRuleId,
          GatewayId,
          GatewayCode,
          IsFallback,
          DecisionStatus,
          DecisionReason
        )
        OUTPUT INSERTED.*
        VALUES (
          @ClientId,
          @PlayerId,
          @TransactionType,
          @Currency,
          @Amount,
          @RequestedTrafficType,
          @DetectedTrafficType,
          @RoutingRuleId,
          @GatewayId,
          @GatewayCode,
          @IsFallback,
          @DecisionStatus,
          @DecisionReason
        );
      `)
    return result.recordset[0]
  },
}

module.exports = { routingRuleRepository }
