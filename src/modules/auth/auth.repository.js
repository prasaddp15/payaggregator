const { sql, getPool } = require('../../config/database')

const authRepository = {
  async findUserByEmail(email) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('Email', sql.NVarChar(255), email)
      .query(`
        SELECT TOP 1
          u.Id,
          u.ClientId,
          u.FullName,
          u.Email,
          u.PasswordHash,
          u.Role,
          u.Status,
          c.CompanyName,
          c.Status AS ClientStatus
        FROM dbo.Users u
        LEFT JOIN dbo.Clients c ON c.Id = u.ClientId
        WHERE u.Email = @Email
      `)

    return result.recordset[0] || null
  },

  async createClientUser(payload) {
    const pool = await getPool()
    const transaction = new sql.Transaction(pool)

    await transaction.begin()

    try {
      const request = new sql.Request(transaction)
      const clientResult = await request
        .input('CompanyName', sql.NVarChar(200), payload.companyName)
        .input('BusinessType', sql.NVarChar(80), payload.businessType)
        .input('Website', sql.NVarChar(300), payload.website || null)
        .input('Country', sql.NVarChar(100), payload.country)
        .input('ContactName', sql.NVarChar(150), payload.fullName)
        .input('ContactEmail', sql.NVarChar(255), payload.email)
        .input('ContactPhone', sql.NVarChar(40), payload.phone || null)
        .input('MonthlyVolume', sql.NVarChar(80), payload.monthlyVolume || null)
        .input('PreferredSettlementCurrency', sql.NVarChar(20), payload.preferredSettlementCurrency)
        .input('UsdtNetwork', sql.NVarChar(30), payload.usdtNetwork || null)
        .input('UsdtWalletAddress', sql.NVarChar(300), payload.usdtWalletAddress || null)
        .input('CallbackUrl', sql.NVarChar(1000), payload.callbackUrl || null)
        .query(`
          INSERT INTO dbo.Clients (
            CompanyName,
            BusinessType,
            Website,
            Country,
            ContactName,
            ContactEmail,
            ContactPhone,
            MonthlyVolume,
            PreferredSettlementCurrency,
            UsdtNetwork,
            UsdtWalletAddress,
            CallbackUrl
          )
          OUTPUT INSERTED.Id
          VALUES (
            @CompanyName,
            @BusinessType,
            @Website,
            @Country,
            @ContactName,
            @ContactEmail,
            @ContactPhone,
            @MonthlyVolume,
            @PreferredSettlementCurrency,
            @UsdtNetwork,
            @UsdtWalletAddress,
            @CallbackUrl
          );
        `)

      const clientId = clientResult.recordset[0].Id

      const userRequest = new sql.Request(transaction)
      const userResult = await userRequest
        .input('ClientId', sql.BigInt, clientId)
        .input('FullName', sql.NVarChar(150), payload.fullName)
        .input('Email', sql.NVarChar(255), payload.email)
        .input('PasswordHash', sql.NVarChar(255), payload.passwordHash)
        .input('Role', sql.NVarChar(40), 'CLIENT_ADMIN')
        .query(`
          INSERT INTO dbo.Users (ClientId, FullName, Email, PasswordHash, Role)
          OUTPUT INSERTED.Id
          VALUES (@ClientId, @FullName, @Email, @PasswordHash, @Role);
        `)

      const apiRequest = new sql.Request(transaction)
      await apiRequest
        .input('ClientId', sql.BigInt, clientId)
        .input('ApiKey', sql.NVarChar(150), payload.apiKey)
        .input('ApiSecretHash', sql.NVarChar(255), payload.apiSecretHash)
        .input('ApiSecretEncrypted', sql.NVarChar(1000), payload.apiSecretEncrypted)
        .query(`
          INSERT INTO dbo.ClientApiCredential (ClientId, ApiKey, ApiSecretHash, ApiSecretEncrypted)
          VALUES (@ClientId, @ApiKey, @ApiSecretHash, @ApiSecretEncrypted);
        `)

      await transaction.commit()

      return {
        clientId,
        userId: userResult.recordset[0].Id,
      }
    } catch (error) {
      await transaction.rollback()
      throw error
    }
  },

  async createAdminUser(payload) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('FullName', sql.NVarChar(150), payload.fullName)
      .input('Email', sql.NVarChar(255), payload.email)
      .input('PasswordHash', sql.NVarChar(255), payload.passwordHash)
      .input('Role', sql.NVarChar(40), 'SUPER_ADMIN')
      .query(`
        INSERT INTO dbo.Users (ClientId, FullName, Email, PasswordHash, Role)
        OUTPUT INSERTED.Id
        VALUES (NULL, @FullName, @Email, @PasswordHash, @Role);
      `)

    return {
      userId: result.recordset[0].Id,
      clientId: null,
    }
  },

  async markLogin(userId) {
    const pool = await getPool()
    await pool
      .request()
      .input('Id', sql.BigInt, userId)
      .query('UPDATE dbo.Users SET LastLoginAt = SYSUTCDATETIME() WHERE Id = @Id')
  },
}

module.exports = { authRepository }
