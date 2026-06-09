const assert = require('node:assert/strict')
const test = require('node:test')
const { hmacSha256Hex } = require('../../src/utils/hash')
const { loadWithMocks } = require('../helpers/moduleMock')

function createRequest({ body, signature, timestamp }) {
  const headers = {
    'x-webhook-signature': signature,
    'x-webhook-timestamp': timestamp,
  }

  return {
    params: { gatewayCode: 'mock' },
    query: {},
    body,
    rawBody: JSON.stringify(body),
    header(name) {
      return headers[String(name).toLowerCase()]
    },
  }
}

test('webhook status mapper normalizes gateway statuses', () => {
  const { mapGatewayStatus } = require('../../src/modules/webhook/webhook.service')

  assert.equal(mapGatewayStatus('succeeded'), 'Success')
  assert.equal(mapGatewayStatus('failure'), 'Failed')
  assert.equal(mapGatewayStatus('canceled'), 'Cancelled')
  assert.equal(mapGatewayStatus('unknown'), null)
})

test('gateway webhook duplicate is accepted once and does not update transaction again', async () => {
  const body = {
    gatewayTransactionId: 'gw_duplicate_1',
    status: 'success',
  }
  const rawBody = JSON.stringify(body)
  const timestamp = String(Math.floor(Date.now() / 1000))
  const signature = hmacSha256Hex('webhook-secret', `${timestamp}.${rawBody}`)
  let appliedWebhookUpdate = false
  const createdLogs = []

  const { module, restore } = loadWithMocks('src/modules/webhook/webhook.service.js', {
    'src/config/env.js': {
      env: {
        webhookSignatureHeader: 'x-webhook-signature',
        webhookTimestampHeader: 'x-webhook-timestamp',
        webhookSignatureToleranceSeconds: 300,
      },
    },
    'src/config/encryption.js': {
      decryptText: () => 'webhook-secret',
    },
    'src/modules/webhook/webhook.repository.js': {
      webhookRepository: {
        findGatewayWithCredential: async () => ({
          GatewayId: 10,
          WebhookSecretEncrypted: 'encrypted-secret',
        }),
        findProcessedDuplicate: async () => ({ Id: 55 }),
        createWebhookLog: async (payload) => {
          createdLogs.push(payload)
          return { Id: 56, ...payload }
        },
      },
    },
    'src/modules/payment/payment.repository.js': {
      paymentRepository: {
        findByGatewayTransactionId: async () => ({ Id: 1 }),
        applyWebhookStatusWithLedger: async () => {
          appliedWebhookUpdate = true
        },
      },
    },
    'src/modules/risk/riskProfile.service.js': {
      riskProfileService: {
        recordPaymentStatus: async () => null,
      },
    },
    'src/modules/callback/clientCallbackLog.service.js': {
      clientCallbackLogService: {
        createAndDispatch: async () => null,
      },
    },
  })

  try {
    const result = await module.webhookService.processGatewayWebhook(createRequest({ body, signature, timestamp }))

    assert.equal(result.processedStatus, 'Duplicate')
    assert.equal(result.duplicateOfWebhookLogId, 55)
    assert.equal(appliedWebhookUpdate, false)
    assert.equal(createdLogs[0].processedStatus, 'Duplicate')
    assert.equal(createdLogs[0].isValid, true)
  } finally {
    restore()
  }
})

test('gateway webhook rejects invalid signature', async () => {
  const body = {
    gatewayTransactionId: 'gw_invalid_sig_1',
    status: 'success',
  }
  const timestamp = String(Math.floor(Date.now() / 1000))
  const createdLogs = []

  const { module, restore } = loadWithMocks('src/modules/webhook/webhook.service.js', {
    'src/config/env.js': {
      env: {
        webhookSignatureHeader: 'x-webhook-signature',
        webhookTimestampHeader: 'x-webhook-timestamp',
        webhookSignatureToleranceSeconds: 300,
      },
    },
    'src/config/encryption.js': {
      decryptText: () => 'webhook-secret',
    },
    'src/modules/webhook/webhook.repository.js': {
      webhookRepository: {
        findGatewayWithCredential: async () => ({
          GatewayId: 10,
          WebhookSecretEncrypted: 'encrypted-secret',
        }),
        createWebhookLog: async (payload) => {
          createdLogs.push(payload)
          return { Id: 1, ...payload }
        },
      },
    },
    'src/modules/payment/payment.repository.js': {
      paymentRepository: {},
    },
    'src/modules/risk/riskProfile.service.js': {
      riskProfileService: {},
    },
    'src/modules/callback/clientCallbackLog.service.js': {
      clientCallbackLogService: {},
    },
  })

  try {
    await assert.rejects(
      () => module.webhookService.processGatewayWebhook(createRequest({ body, signature: 'bad-signature', timestamp })),
      (error) => error.statusCode === 401 && /invalid/i.test(error.message)
    )
    assert.equal(createdLogs[0].isValid, false)
    assert.equal(createdLogs[0].processedStatus, 'Failed')
  } finally {
    restore()
  }
})
