const { sql, getPool } = require('../../config/database')

const gatewayRepository = {
  async list() {
    const pool = await getPool()
    const result = await pool.request().query(`
      IF OBJECT_ID('dbo.GatewayProvider', 'U') IS NULL
        SELECT CAST(NULL AS BIGINT) AS Id WHERE 1 = 0;
      ELSE
        SELECT
          Id,
          Name,
          Code,
          BaseUrl,
          IsActive,
          Priority,
          DailyLimit,
          MonthlyLimit,
          MinAmount,
          MaxAmount,
          SupportedCurrencies,
          SupportsPayin,
          SupportsPayout,
          SupportsRefund,
          SupportsBalanceCheck,
          CreatedAt,
          UpdatedAt
        FROM dbo.GatewayProvider
        ORDER BY Priority ASC, Id DESC;
    `)
    return result.recordset
  },

  async findById(id) {
    const pool = await getPool()
    const result = await pool.request().input('Id', sql.BigInt, id).query(`
      SELECT TOP 1
        Id,
        Name,
        Code,
        BaseUrl,
        IsActive,
        Priority,
        DailyLimit,
        MonthlyLimit,
        MinAmount,
        MaxAmount,
        SupportedCurrencies,
        SupportsPayin,
        SupportsPayout,
        SupportsRefund,
        SupportsBalanceCheck,
        CreatedAt,
        UpdatedAt
      FROM dbo.GatewayProvider
      WHERE Id = @Id;
    `)
    return result.recordset[0] || null
  },

  async findByCode(code) {
    const pool = await getPool()
    const result = await pool.request().input('Code', sql.NVarChar(50), code).query(`
      SELECT TOP 1 * FROM dbo.GatewayProvider WHERE Code = @Code;
    `)
    return result.recordset[0] || null
  },

  async create(payload) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('Name', sql.NVarChar(150), payload.name || payload.Name)
      .input('Code', sql.NVarChar(50), payload.code || payload.Code)
      .input('BaseUrl', sql.NVarChar(500), payload.baseUrl || payload.BaseUrl || null)
      .input('IsActive', sql.Bit, payload.isActive ?? payload.IsActive ?? true)
      .input('Priority', sql.Int, payload.priority ?? payload.Priority ?? 100)
      .input('DailyLimit', sql.Decimal(18, 2), payload.dailyLimit ?? payload.DailyLimit ?? null)
      .input('MonthlyLimit', sql.Decimal(18, 2), payload.monthlyLimit ?? payload.MonthlyLimit ?? null)
      .input('MinAmount', sql.Decimal(18, 2), payload.minAmount ?? payload.MinAmount ?? null)
      .input('MaxAmount', sql.Decimal(18, 2), payload.maxAmount ?? payload.MaxAmount ?? null)
      .input('SupportedCurrencies', sql.NVarChar(500), payload.supportedCurrencies || payload.SupportedCurrencies || 'INR')
      .input('SupportsPayin', sql.Bit, payload.supportsPayin ?? payload.SupportsPayin ?? true)
      .input('SupportsPayout', sql.Bit, payload.supportsPayout ?? payload.SupportsPayout ?? true)
      .input('SupportsRefund', sql.Bit, payload.supportsRefund ?? payload.SupportsRefund ?? false)
      .input('SupportsBalanceCheck', sql.Bit, payload.supportsBalanceCheck ?? payload.SupportsBalanceCheck ?? false)
      .query(`
        INSERT INTO dbo.GatewayProvider (
          Name,
          Code,
          BaseUrl,
          IsActive,
          Priority,
          DailyLimit,
          MonthlyLimit,
          MinAmount,
          MaxAmount,
          SupportedCurrencies,
          SupportsPayin,
          SupportsPayout,
          SupportsRefund,
          SupportsBalanceCheck
        )
        OUTPUT INSERTED.*
        VALUES (
          @Name,
          @Code,
          @BaseUrl,
          @IsActive,
          @Priority,
          @DailyLimit,
          @MonthlyLimit,
          @MinAmount,
          @MaxAmount,
          @SupportedCurrencies,
          @SupportsPayin,
          @SupportsPayout,
          @SupportsRefund,
          @SupportsBalanceCheck
        );
      `)
    return result.recordset[0]
  },

  async update(id, payload) {
    const pool = await getPool()
    const current = await this.findById(id)
    if (!current) return null

    const result = await pool
      .request()
      .input('Id', sql.BigInt, id)
      .input('Name', sql.NVarChar(150), payload.name ?? payload.Name ?? current.Name)
      .input('Code', sql.NVarChar(50), payload.code ?? payload.Code ?? current.Code)
      .input('BaseUrl', sql.NVarChar(500), payload.baseUrl ?? payload.BaseUrl ?? current.BaseUrl)
      .input('IsActive', sql.Bit, payload.isActive ?? payload.IsActive ?? current.IsActive)
      .input('Priority', sql.Int, payload.priority ?? payload.Priority ?? current.Priority)
      .input('DailyLimit', sql.Decimal(18, 2), payload.dailyLimit ?? payload.DailyLimit ?? current.DailyLimit)
      .input('MonthlyLimit', sql.Decimal(18, 2), payload.monthlyLimit ?? payload.MonthlyLimit ?? current.MonthlyLimit)
      .input('MinAmount', sql.Decimal(18, 2), payload.minAmount ?? payload.MinAmount ?? current.MinAmount)
      .input('MaxAmount', sql.Decimal(18, 2), payload.maxAmount ?? payload.MaxAmount ?? current.MaxAmount)
      .input('SupportedCurrencies', sql.NVarChar(500), payload.supportedCurrencies ?? payload.SupportedCurrencies ?? current.SupportedCurrencies)
      .input('SupportsPayin', sql.Bit, payload.supportsPayin ?? payload.SupportsPayin ?? current.SupportsPayin)
      .input('SupportsPayout', sql.Bit, payload.supportsPayout ?? payload.SupportsPayout ?? current.SupportsPayout)
      .input('SupportsRefund', sql.Bit, payload.supportsRefund ?? payload.SupportsRefund ?? current.SupportsRefund)
      .input('SupportsBalanceCheck', sql.Bit, payload.supportsBalanceCheck ?? payload.SupportsBalanceCheck ?? current.SupportsBalanceCheck)
      .query(`
        UPDATE dbo.GatewayProvider
        SET Name = @Name,
            Code = @Code,
            BaseUrl = @BaseUrl,
            IsActive = @IsActive,
            Priority = @Priority,
            DailyLimit = @DailyLimit,
            MonthlyLimit = @MonthlyLimit,
            MinAmount = @MinAmount,
            MaxAmount = @MaxAmount,
            SupportedCurrencies = @SupportedCurrencies,
            SupportsPayin = @SupportsPayin,
            SupportsPayout = @SupportsPayout,
            SupportsRefund = @SupportsRefund,
            SupportsBalanceCheck = @SupportsBalanceCheck,
            UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.*
        WHERE Id = @Id;
      `)
    return result.recordset[0] || null
  },

  async updateStatus(id, isActive) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('Id', sql.BigInt, id)
      .input('IsActive', sql.Bit, isActive)
      .query(`
        UPDATE dbo.GatewayProvider
        SET IsActive = @IsActive,
            UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.*
        WHERE Id = @Id;
      `)
    return result.recordset[0] || null
  },

  async deactivate(id) {
    return this.updateStatus(id, false)
  },

  async saveCredentials(gatewayId, payload) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('GatewayId', sql.BigInt, gatewayId)
      .input('MerchantId', sql.NVarChar(200), payload.merchantId || payload.MerchantId || null)
      .input('ApiKeyEncrypted', sql.NVarChar(sql.MAX), payload.apiKeyEncrypted || null)
      .input('SecretKeyEncrypted', sql.NVarChar(sql.MAX), payload.secretKeyEncrypted || null)
      .input('WebhookSecretEncrypted', sql.NVarChar(sql.MAX), payload.webhookSecretEncrypted || null)
      .input('Environment', sql.NVarChar(30), payload.environment || payload.Environment || 'Sandbox')
      .input('IsActive', sql.Bit, payload.isActive ?? payload.IsActive ?? true)
      .query(`
        INSERT INTO dbo.GatewayCredential (
          GatewayId,
          MerchantId,
          ApiKeyEncrypted,
          SecretKeyEncrypted,
          WebhookSecretEncrypted,
          Environment,
          IsActive
        )
        OUTPUT INSERTED.Id, INSERTED.GatewayId, INSERTED.MerchantId, INSERTED.Environment, INSERTED.IsActive, INSERTED.CreatedAt, INSERTED.UpdatedAt
        VALUES (
          @GatewayId,
          @MerchantId,
          @ApiKeyEncrypted,
          @SecretKeyEncrypted,
          @WebhookSecretEncrypted,
          @Environment,
          @IsActive
        );
      `)
    return result.recordset[0]
  },

  async updateCredentials(gatewayId, payload) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('GatewayId', sql.BigInt, gatewayId)
      .input('MerchantId', sql.NVarChar(200), payload.merchantId || payload.MerchantId || null)
      .input('ApiKeyEncrypted', sql.NVarChar(sql.MAX), payload.apiKeyEncrypted || null)
      .input('SecretKeyEncrypted', sql.NVarChar(sql.MAX), payload.secretKeyEncrypted || null)
      .input('WebhookSecretEncrypted', sql.NVarChar(sql.MAX), payload.webhookSecretEncrypted || null)
      .input('Environment', sql.NVarChar(30), payload.environment || payload.Environment || 'Sandbox')
      .input('IsActive', sql.Bit, payload.isActive ?? payload.IsActive ?? true)
      .query(`
        UPDATE dbo.GatewayCredential
        SET MerchantId = @MerchantId,
            ApiKeyEncrypted = COALESCE(@ApiKeyEncrypted, ApiKeyEncrypted),
            SecretKeyEncrypted = COALESCE(@SecretKeyEncrypted, SecretKeyEncrypted),
            WebhookSecretEncrypted = COALESCE(@WebhookSecretEncrypted, WebhookSecretEncrypted),
            IsActive = @IsActive,
            UpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.Id, INSERTED.GatewayId, INSERTED.MerchantId, INSERTED.Environment, INSERTED.IsActive, INSERTED.CreatedAt, INSERTED.UpdatedAt
        WHERE GatewayId = @GatewayId
          AND Environment = @Environment;
      `)

    if (result.recordset[0]) return result.recordset[0]
    return this.saveCredentials(gatewayId, payload)
  },

  async findActiveCredential(gatewayId, environment = 'Sandbox') {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('GatewayId', sql.BigInt, gatewayId)
      .input('Environment', sql.NVarChar(30), environment)
      .query(`
        SELECT TOP 1
          Id,
          GatewayId,
          MerchantId,
          ApiKeyEncrypted,
          SecretKeyEncrypted,
          WebhookSecretEncrypted,
          Environment,
          IsActive,
          CreatedAt,
          UpdatedAt
        FROM dbo.GatewayCredential
        WHERE GatewayId = @GatewayId
          AND Environment = @Environment
          AND IsActive = 1
        ORDER BY Id DESC;
      `)
    return result.recordset[0] || null
  },

  async createHealthLog(payload) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('GatewayId', sql.BigInt, payload.gatewayId)
      .input('TransactionType', sql.NVarChar(30), payload.transactionType)
      .input('SuccessCount', sql.Int, payload.successCount || 0)
      .input('FailureCount', sql.Int, payload.failureCount || 0)
      .input('SuccessRate', sql.Decimal(9, 4), payload.successRate || 0)
      .input('AverageResponseMs', sql.Int, payload.averageResponseMs || null)
      .input('IsHealthy', sql.Bit, payload.isHealthy)
      .query(`
        INSERT INTO dbo.GatewayHealthLog (
          GatewayId,
          TransactionType,
          SuccessCount,
          FailureCount,
          SuccessRate,
          AverageResponseMs,
          IsHealthy
        )
        OUTPUT INSERTED.*
        VALUES (
          @GatewayId,
          @TransactionType,
          @SuccessCount,
          @FailureCount,
          @SuccessRate,
          @AverageResponseMs,
          @IsHealthy
        );
      `)
    return result.recordset[0]
  },

  async listHealthLogs(gatewayId, limit = 20) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('GatewayId', sql.BigInt, gatewayId)
      .input('Limit', sql.Int, limit)
      .query(`
        SELECT TOP (@Limit) *
        FROM dbo.GatewayHealthLog
        WHERE GatewayId = @GatewayId
        ORDER BY CheckedAt DESC, Id DESC;
      `)
    return result.recordset
  },
}

module.exports = { gatewayRepository }
