const { sql, getPool } = require('../../config/database')

const riskProfileRepository = {
  async listAll() {
    const pool = await getPool()
    const result = await pool.request().query(`
      SELECT
        rp.*,
        c.CompanyName
      FROM dbo.PlayerRiskProfile rp
      INNER JOIN dbo.Clients c ON c.Id = rp.ClientId
      ORDER BY rp.LastUpdatedAt DESC, rp.Id DESC;
    `)
    return result.recordset
  },

  async listByClient(clientId) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, clientId)
      .query('SELECT * FROM dbo.PlayerRiskProfile WHERE ClientId = @ClientId ORDER BY LastUpdatedAt DESC')
    return result.recordset
  },

  async setBlocked(id, isBlocked = true) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('Id', sql.BigInt, id)
      .input('IsBlocked', sql.Bit, isBlocked)
      .query(`
        UPDATE dbo.PlayerRiskProfile
        SET IsBlocked = @IsBlocked,
            RiskLevel = CASE WHEN @IsBlocked = 1 THEN 'RepeatChargeback' ELSE RiskLevel END,
            LastUpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.*
        WHERE Id = @Id;
      `)
    return result.recordset[0] || null
  },

  async upsert(profile) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, profile.clientId)
      .input('PlayerId', sql.NVarChar(150), profile.playerId)
      .input('EmailHash', sql.NVarChar(500), profile.emailHash || null)
      .input('PhoneHash', sql.NVarChar(500), profile.phoneHash || null)
      .input('DeviceHash', sql.NVarChar(500), profile.deviceHash || null)
      .input('IpAddress', sql.NVarChar(100), profile.ipAddress || null)
      .input('BankOrUpiHash', sql.NVarChar(500), profile.bankOrUpiHash || null)
      .input('CryptoAddressHash', sql.NVarChar(500), profile.cryptoAddressHash || null)
      .input('RiskLevel', sql.NVarChar(40), profile.riskLevel || null)
      .query(`
        MERGE dbo.PlayerRiskProfile AS target
        USING (SELECT @ClientId AS ClientId, @PlayerId AS PlayerId) AS source
          ON target.ClientId = source.ClientId
         AND target.PlayerId = source.PlayerId
        WHEN MATCHED THEN
          UPDATE SET
            EmailHash = COALESCE(@EmailHash, target.EmailHash),
            PhoneHash = COALESCE(@PhoneHash, target.PhoneHash),
            DeviceHash = COALESCE(@DeviceHash, target.DeviceHash),
            IpAddress = COALESCE(@IpAddress, target.IpAddress),
            BankOrUpiHash = COALESCE(@BankOrUpiHash, target.BankOrUpiHash),
            CryptoAddressHash = COALESCE(@CryptoAddressHash, target.CryptoAddressHash),
            RiskLevel = COALESCE(@RiskLevel, target.RiskLevel),
            LastUpdatedAt = SYSUTCDATETIME()
        WHEN NOT MATCHED THEN
          INSERT (
            ClientId,
            PlayerId,
            EmailHash,
            PhoneHash,
            DeviceHash,
            IpAddress,
            BankOrUpiHash,
            CryptoAddressHash,
            RiskLevel
          )
          VALUES (
            @ClientId,
            @PlayerId,
            @EmailHash,
            @PhoneHash,
            @DeviceHash,
            @IpAddress,
            @BankOrUpiHash,
            @CryptoAddressHash,
            COALESCE(@RiskLevel, 'NoRisk')
          )
        OUTPUT INSERTED.*;
      `)
    return result.recordset[0]
  },

  async updateCounters(payload) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('ClientId', sql.BigInt, payload.clientId)
      .input('PlayerId', sql.NVarChar(150), payload.playerId)
      .input('RefundDelta', sql.Int, payload.refundDelta || 0)
      .input('ChargebackDelta', sql.Int, payload.chargebackDelta || 0)
      .input('SuccessfulDepositDelta', sql.Int, payload.successfulDepositDelta || 0)
      .input('FailedTransactionDelta', sql.Int, payload.failedTransactionDelta || 0)
      .query(`
        MERGE dbo.PlayerRiskProfile AS target
        USING (SELECT @ClientId AS ClientId, @PlayerId AS PlayerId) AS source
          ON target.ClientId = source.ClientId
         AND target.PlayerId = source.PlayerId
        WHEN MATCHED THEN
          UPDATE SET
            RefundCount = RefundCount + @RefundDelta,
            ChargebackCount = ChargebackCount + @ChargebackDelta,
            SuccessfulDepositCount = SuccessfulDepositCount + @SuccessfulDepositDelta,
            FailedTransactionCount = FailedTransactionCount + @FailedTransactionDelta,
            LastUpdatedAt = SYSUTCDATETIME()
        WHEN NOT MATCHED THEN
          INSERT (
            ClientId,
            PlayerId,
            RefundCount,
            ChargebackCount,
            SuccessfulDepositCount,
            FailedTransactionCount,
            RiskLevel
          )
          VALUES (
            @ClientId,
            @PlayerId,
            @RefundDelta,
            @ChargebackDelta,
            @SuccessfulDepositDelta,
            @FailedTransactionDelta,
            'NoRisk'
          );

        UPDATE dbo.PlayerRiskProfile
        SET RiskLevel = CASE
              WHEN IsBlocked = 1 THEN 'RepeatChargeback'
              WHEN ChargebackCount >= 2 THEN 'RepeatChargeback'
              WHEN ChargebackCount = 1 THEN 'HighRisk'
              WHEN FailedTransactionCount >= 5 THEN 'HighRisk'
              WHEN RefundCount >= 3 THEN 'MediumRisk'
              WHEN SuccessfulDepositCount >= 3 AND ChargebackCount = 0 THEN 'LowRisk'
              ELSE 'NoRisk'
            END,
            LastUpdatedAt = SYSUTCDATETIME()
        OUTPUT INSERTED.*
        WHERE ClientId = @ClientId
          AND PlayerId = @PlayerId;
      `)
    return result.recordset[0]
  },
}

module.exports = { riskProfileRepository }
