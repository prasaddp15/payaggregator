const assert = require('node:assert/strict')
const test = require('node:test')
const { createApp } = require('../src/app')
const { sql, getPool } = require('../src/config/database')
const { encryptText } = require('../src/config/encryption')
const { SETTLEMENT_STATUS } = require('../src/constants/status.constants')
const { hmacSha256Hex, sha256 } = require('../src/utils/hash')
const { chargebackService } = require('../src/modules/chargeback/chargeback.service')
const { paymentRepository } = require('../src/modules/payment/payment.repository')
const { refundService } = require('../src/modules/refund/refund.service')
const { settlementService } = require('../src/modules/settlement/settlement.service')

function uniquePrefix() {
  return `p17_${Date.now().toString(36)}_${Math.random().toString(16).slice(2, 8)}`
}

async function createFixture(pool, prefix) {
  const apiKey = `or_test_${prefix}`
  const apiSecret = `secret_${prefix}`
  const apiSecretHash = sha256(apiSecret)
  const webhookSecret = `webhook_${prefix}`
  const gatewayCode = `gw${prefix}`.replace(/_/g, '').slice(0, 48)

  await pool.request().query(`
    IF COL_LENGTH('dbo.ClientApiCredential', 'ApiSecretEncrypted') IS NULL
    BEGIN
      ALTER TABLE dbo.ClientApiCredential
      ADD ApiSecretEncrypted NVARCHAR(1000) NULL;
    END;
  `)

  const clientResult = await pool.request()
    .input('CompanyName', sql.NVarChar(200), `Phase17 ${prefix}`)
    .input('ContactEmail', sql.NVarChar(255), `${prefix}@phase17.test`)
    .query(`
      INSERT INTO dbo.Clients (
        CompanyName,
        BusinessType,
        Country,
        ContactName,
        ContactEmail,
        Status
      )
      OUTPUT INSERTED.Id
      VALUES (
        @CompanyName,
        'Gaming',
        'India',
        'Phase 17 Tester',
        @ContactEmail,
        'Active'
      );
    `)
  const clientId = clientResult.recordset[0].Id

  const gatewayResult = await pool.request()
    .input('Name', sql.NVarChar(150), `Phase17 Gateway ${prefix}`)
    .input('Code', sql.NVarChar(50), gatewayCode)
    .query(`
      INSERT INTO dbo.GatewayProvider (
        Name,
        Code,
        BaseUrl,
        IsActive,
        Priority,
        SupportedCurrencies,
        SupportsPayin,
        SupportsPayout,
        SupportsRefund,
        SupportsBalanceCheck
      )
      OUTPUT INSERTED.Id
      VALUES (
        @Name,
        @Code,
        'https://phase17-gateway.test',
        1,
        1,
        'INR',
        1,
        1,
        1,
        1
      );
    `)
  const gatewayId = gatewayResult.recordset[0].Id

  await pool.request()
    .input('ClientId', sql.BigInt, clientId)
    .input('ApiKey', sql.NVarChar(150), apiKey)
    .input('ApiSecretHash', sql.NVarChar(255), apiSecretHash)
    .input('ApiSecretEncrypted', sql.NVarChar(1000), encryptText(apiSecret))
    .query(`
      INSERT INTO dbo.ClientApiCredential (ClientId, ApiKey, ApiSecretHash, ApiSecretEncrypted, IsActive)
      VALUES (@ClientId, @ApiKey, @ApiSecretHash, @ApiSecretEncrypted, 1);
    `)

  await pool.request()
    .input('GatewayId', sql.BigInt, gatewayId)
    .input('WebhookSecretEncrypted', sql.NVarChar(sql.MAX), encryptText(webhookSecret))
    .query(`
      INSERT INTO dbo.GatewayCredential (
        GatewayId,
        MerchantId,
        WebhookSecretEncrypted,
        Environment,
        IsActive
      )
      VALUES (
        @GatewayId,
        'phase17-merchant',
        @WebhookSecretEncrypted,
        'Sandbox',
        1
      );
    `)

  for (const rule of [
    { transactionType: 'PAYIN', trafficType: 'FTD' },
    { transactionType: 'PAYIN', trafficType: 'NORMAL' },
    { transactionType: 'PAYOUT', trafficType: 'FTD' },
    { transactionType: 'PAYOUT', trafficType: 'NORMAL' },
  ]) {
    await pool.request()
      .input('ClientId', sql.BigInt, clientId)
      .input('GatewayId', sql.BigInt, gatewayId)
      .input('TransactionType', sql.NVarChar(30), rule.transactionType)
      .input('TrafficType', sql.NVarChar(30), rule.trafficType)
      .query(`
        INSERT INTO dbo.GatewayRoutingRule (
          ClientId,
          GatewayId,
          TransactionType,
          Currency,
          TrafficType,
          Priority,
          IsFallbackAllowed,
          IsActive
        )
        VALUES (
          @ClientId,
          @GatewayId,
          @TransactionType,
          'INR',
          @TrafficType,
          1,
          1,
          1
        );
      `)
  }

  return {
    clientId,
    gatewayId,
    gatewayCode,
    apiKey,
    apiSecret,
    apiSecretHash,
    webhookSecret,
  }
}

async function cleanupFixture(pool, fixture) {
  if (!fixture?.clientId || !fixture?.gatewayId) return

  const request = () => pool.request()
    .input('ClientId', sql.BigInt, fixture.clientId)
    .input('GatewayId', sql.BigInt, fixture.gatewayId)

  await request().query(`
    DELETE FROM dbo.ClientCallbackLog WHERE ClientId = @ClientId;
    DELETE FROM dbo.PaymentWebhookLog WHERE GatewayId = @GatewayId OR TransactionId IN (SELECT Id FROM dbo.PaymentTransaction WHERE ClientId = @ClientId);
    DELETE FROM dbo.GatewayRoutingDecisionLog WHERE ClientId = @ClientId OR GatewayId = @GatewayId;
    DELETE FROM dbo.IdempotencyKey WHERE ClientId = @ClientId;
    DELETE FROM dbo.ClientLedger WHERE ClientId = @ClientId;
    DELETE FROM dbo.RefundTransaction WHERE ClientId = @ClientId;
    DELETE FROM dbo.ChargebackTransaction WHERE ClientId = @ClientId;
    DELETE FROM dbo.ClientSettlementRequest WHERE ClientId = @ClientId;
    DELETE FROM dbo.PlayerRiskProfile WHERE ClientId = @ClientId;
    DELETE FROM dbo.PaymentTransaction WHERE ClientId = @ClientId;
    DELETE FROM dbo.GatewayRoutingRule WHERE ClientId = @ClientId OR GatewayId = @GatewayId;
    DELETE FROM dbo.GatewayFeeConfig WHERE GatewayId = @GatewayId;
    DELETE FROM dbo.ClientGatewayConfig WHERE ClientId = @ClientId OR GatewayId = @GatewayId;
    DELETE FROM dbo.GatewayCredential WHERE GatewayId = @GatewayId;
    DELETE FROM dbo.ClientApiCredential WHERE ClientId = @ClientId;
    DELETE FROM dbo.ClientIpWhitelist WHERE ClientId = @ClientId;
    DELETE FROM dbo.GatewayProvider WHERE Id = @GatewayId;
    DELETE FROM dbo.Clients WHERE Id = @ClientId;
  `)
}

async function startServer() {
  const app = createApp()
  return new Promise((resolve) => {
    const server = app.listen(0, () => resolve(server))
  })
}

async function stopServer(server) {
  if (!server) return
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()))
  })
}

async function clientRequest(baseUrl, path, fixture, { method = 'GET', body = null, idempotencyKey = null } = {}) {
  const rawBody = body ? JSON.stringify(body) : ''
  const timestamp = String(Math.floor(Date.now() / 1000))
  const signaturePayload = [
    timestamp,
    method.toUpperCase(),
    path,
    rawBody || '{}',
  ].join('.')
  const headers = {
    'x-api-key': fixture.apiKey,
    'x-api-timestamp': timestamp,
    'x-api-signature': hmacSha256Hex(fixture.apiSecret, signaturePayload),
  }

  if (body) headers['content-type'] = 'application/json'
  if (idempotencyKey) headers['idempotency-key'] = idempotencyKey

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: rawBody || undefined,
  })
  const payload = await response.json().catch(() => null)
  return { response, payload }
}

async function webhookRequest(baseUrl, fixture, body) {
  const rawBody = JSON.stringify(body)
  const timestamp = String(Math.floor(Date.now() / 1000))
  const signature = hmacSha256Hex(fixture.webhookSecret, `${timestamp}.${rawBody}`)
  const response = await fetch(`${baseUrl}/api/payment/webhook/${fixture.gatewayCode}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-webhook-environment': 'Sandbox',
      'x-webhook-timestamp': timestamp,
      'x-webhook-signature': signature,
    },
    body: rawBody,
  })
  const payload = await response.json().catch(() => null)
  return { response, payload }
}

test('phase 17 regression flow covers pay-in, payout, webhook duplicate, settlement, refund, and chargeback', async (t) => {
  let pool
  let server
  let fixture

  try {
    pool = await getPool()
    await pool.request().query('SELECT 1 AS Ready;')
  } catch (error) {
    t.skip(`MSSQL unavailable: ${error.message}`)
    return
  }

  try {
    const prefix = uniquePrefix()
    fixture = await createFixture(pool, prefix)
    server = await startServer()
    const baseUrl = `http://127.0.0.1:${server.address().port}`

    const payinBody = {
      clientOrderId: `payin_${prefix}`,
      playerId: `player_${prefix}`,
      amount: 1000,
      currency: 'INR',
    }
    const payin = await clientRequest(baseUrl, '/api/client/payment/payin/create', fixture, {
      method: 'POST',
      body: payinBody,
      idempotencyKey: `idem_payin_${prefix}`,
    })

    assert.equal(payin.response.status, 201)
    assert.equal(payin.payload.success, true)
    assert.equal(payin.payload.data.transactionType, 'PAYIN')
    assert.equal(payin.payload.data.status, 'Created')
    assert.ok(payin.payload.data.gatewayTransactionId)

    const payinStatus = await clientRequest(baseUrl, `/api/client/payment/payin/status/${payin.payload.data.internalTransactionId}`, fixture)
    assert.equal(payinStatus.response.status, 200)
    assert.equal(payinStatus.payload.data.internalTransactionId, payin.payload.data.internalTransactionId)

    const webhook = await webhookRequest(baseUrl, fixture, {
      gatewayTransactionId: payin.payload.data.gatewayTransactionId,
      status: 'success',
    })
    assert.equal(webhook.response.status, 200)
    assert.equal(webhook.payload.data.processedStatus, 'Accepted')
    assert.equal(webhook.payload.data.transactionUpdated, true)
    assert.ok(webhook.payload.data.ledgerEntryId)

    const duplicateWebhook = await webhookRequest(baseUrl, fixture, {
      gatewayTransactionId: payin.payload.data.gatewayTransactionId,
      status: 'success',
    })
    assert.equal(duplicateWebhook.response.status, 200)
    assert.equal(duplicateWebhook.payload.data.processedStatus, 'Duplicate')

    const payout = await clientRequest(baseUrl, '/api/client/payment/payout/create', fixture, {
      method: 'POST',
      body: {
        clientOrderId: `payout_${prefix}`,
        playerId: `player_${prefix}`,
        amount: 100,
        currency: 'INR',
      },
      idempotencyKey: `idem_payout_${prefix}`,
    })
    assert.equal(payout.response.status, 201)
    assert.equal(payout.payload.data.transactionType, 'PAYOUT')
    assert.equal(payout.payload.data.status, 'Created')

    const payoutStatus = await clientRequest(baseUrl, `/api/client/payment/payout/status/${payout.payload.data.internalTransactionId}`, fixture)
    assert.equal(payoutStatus.response.status, 200)
    assert.equal(payoutStatus.payload.data.internalTransactionId, payout.payload.data.internalTransactionId)

    const settlement = await settlementService.request({
      requestedAmount: 100,
      currency: 'INR',
      settlementCurrency: 'INR',
    }, {
      clientId: fixture.clientId,
      userId: null,
    })
    assert.equal(settlement.Status, 'Requested')

    const paidSettlement = await settlementService.transition(settlement.Id, SETTLEMENT_STATUS.PAID, null)
    assert.equal(paidSettlement.Status, 'Paid')
    assert.ok(paidSettlement.LedgerEntryId)

    const originalPayin = await paymentRepository.findByInternalTransactionId(payin.payload.data.internalTransactionId)

    const refund = await refundService.create({
      originalTransactionId: originalPayin.Id,
      amount: 10,
      reason: 'Phase 17 refund test',
    })
    assert.equal(refund.Status, 'Success')
    assert.ok(refund.LedgerEntryId)

    const chargeback = await chargebackService.create({
      originalTransactionId: originalPayin.Id,
      amount: 5,
      reason: 'Phase 17 chargeback test',
    })
    assert.equal(chargeback.Status, 'Accepted')
    assert.ok(chargeback.LedgerEntryId)
    assert.ok(chargeback.RiskProfileId)
  } finally {
    await new Promise((resolve) => setTimeout(resolve, 50))
    await stopServer(server)
    if (pool && fixture) await cleanupFixture(pool, fixture)
    if (pool) await pool.close()
  }
})
