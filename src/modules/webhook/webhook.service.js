const { env } = require('../../config/env')
const { decryptText } = require('../../config/encryption')
const { PAYMENT_TRANSACTION_STATUS, WEBHOOK_PROCESSED_STATUS } = require('../../constants/status.constants')
const { hmacSha256Hex, timingSafeEqualHex } = require('../../utils/hash')
const { clientCallbackLogService } = require('../callback/clientCallbackLog.service')
const { paymentRepository } = require('../payment/payment.repository')
const { riskProfileService } = require('../risk/riskProfile.service')
const { webhookRepository } = require('./webhook.repository')

function httpError(message, statusCode = 400) {
  const error = new Error(message)
  error.statusCode = statusCode
  return error
}

function normalizeSignature(signature) {
  return String(signature || '').replace(/^sha256=/i, '').trim()
}

function buildWebhookSignaturePayload(rawBody, timestamp) {
  return timestamp ? `${timestamp}.${rawBody}` : rawBody
}

function mapGatewayStatus(status) {
  const normalized = String(status || '').trim().toLowerCase()
  const map = {
    created: PAYMENT_TRANSACTION_STATUS.CREATED,
    pending: PAYMENT_TRANSACTION_STATUS.PENDING,
    processing: PAYMENT_TRANSACTION_STATUS.PROCESSING,
    success: PAYMENT_TRANSACTION_STATUS.SUCCESS,
    succeeded: PAYMENT_TRANSACTION_STATUS.SUCCESS,
    completed: PAYMENT_TRANSACTION_STATUS.SUCCESS,
    failed: PAYMENT_TRANSACTION_STATUS.FAILED,
    failure: PAYMENT_TRANSACTION_STATUS.FAILED,
    cancelled: PAYMENT_TRANSACTION_STATUS.CANCELLED,
    canceled: PAYMENT_TRANSACTION_STATUS.CANCELLED,
    expired: PAYMENT_TRANSACTION_STATUS.EXPIRED,
    refunded: PAYMENT_TRANSACTION_STATUS.REFUNDED,
    chargeback: PAYMENT_TRANSACTION_STATUS.CHARGEBACK,
  }
  return map[normalized] || null
}

const webhookService = {
  async processGatewayWebhook(req) {
    const gatewayCode = req.params.gatewayCode
    const signature = req.header(env.webhookSignatureHeader)
    const timestamp = req.header(env.webhookTimestampHeader)
    const environment = req.header('x-webhook-environment') || req.query.environment || 'Sandbox'
    const rawPayload = req.rawBody || JSON.stringify(req.body || {})

    const gateway = await webhookRepository.findGatewayWithCredential(gatewayCode, environment)

    if (!gateway) {
      await webhookRepository.createWebhookLog({
        rawPayload,
        signature,
        isValid: false,
        processedStatus: WEBHOOK_PROCESSED_STATUS.FAILED,
        errorMessage: `Gateway not found or inactive: ${gatewayCode}`,
      })
      throw httpError('Gateway not found or inactive', 404)
    }

    if (!signature) {
      await webhookRepository.createWebhookLog({
        gatewayId: gateway.GatewayId,
        rawPayload,
        signature,
        isValid: false,
        processedStatus: WEBHOOK_PROCESSED_STATUS.FAILED,
        errorMessage: 'Webhook signature is required',
      })
      throw httpError('Webhook signature is required', 401)
    }

    if (!gateway.WebhookSecretEncrypted) {
      await webhookRepository.createWebhookLog({
        gatewayId: gateway.GatewayId,
        rawPayload,
        signature,
        isValid: false,
        processedStatus: WEBHOOK_PROCESSED_STATUS.FAILED,
        errorMessage: 'Gateway webhook secret is not configured',
      })
      throw httpError('Gateway webhook secret is not configured', 401)
    }

    if (timestamp) {
      const timestampSeconds = Number(timestamp)
      const nowSeconds = Math.floor(Date.now() / 1000)
      if (!Number.isFinite(timestampSeconds) || Math.abs(nowSeconds - timestampSeconds) > env.webhookSignatureToleranceSeconds) {
        await webhookRepository.createWebhookLog({
          gatewayId: gateway.GatewayId,
          rawPayload,
          signature,
          isValid: false,
          processedStatus: WEBHOOK_PROCESSED_STATUS.FAILED,
          errorMessage: 'Webhook signature timestamp is invalid or expired',
        })
        throw httpError('Webhook signature timestamp is invalid or expired', 401)
      }
    }

    const webhookSecret = decryptText(gateway.WebhookSecretEncrypted)
    const expectedSignature = hmacSha256Hex(webhookSecret, buildWebhookSignaturePayload(rawPayload, timestamp))
    const isValid = timingSafeEqualHex(expectedSignature, normalizeSignature(signature))
    const gatewayTransactionId = req.body?.gatewayTransactionId || req.body?.transactionId || null

    if (!isValid) {
      await webhookRepository.createWebhookLog({
        gatewayId: gateway.GatewayId,
        gatewayTransactionId,
        rawPayload,
        signature,
        isValid: false,
        processedStatus: WEBHOOK_PROCESSED_STATUS.FAILED,
        errorMessage: 'Webhook signature is invalid',
      })
      throw httpError('Webhook signature is invalid', 401)
    }

    const duplicate = await webhookRepository.findProcessedDuplicate({
      gatewayId: gateway.GatewayId,
      signature,
      gatewayTransactionId,
      rawPayload,
    })

    if (duplicate) {
      const duplicateLog = await webhookRepository.createWebhookLog({
        gatewayId: gateway.GatewayId,
        gatewayTransactionId,
        rawPayload,
        signature,
        isValid: true,
        processedStatus: WEBHOOK_PROCESSED_STATUS.DUPLICATE,
        errorMessage: 'Duplicate webhook ignored',
      })

      return {
        gatewayCode,
        gatewayId: gateway.GatewayId,
        received: true,
        processedStatus: WEBHOOK_PROCESSED_STATUS.DUPLICATE,
        webhookLogId: duplicateLog.Id,
        duplicateOfWebhookLogId: duplicate.Id,
      }
    }

    const transaction = gatewayTransactionId ? await paymentRepository.findByGatewayTransactionId(gatewayTransactionId) : null

    const log = await webhookRepository.createWebhookLog({
      gatewayId: gateway.GatewayId,
      transactionId: transaction?.Id || null,
      gatewayTransactionId,
      rawPayload,
      signature,
      isValid: true,
      processedStatus: WEBHOOK_PROCESSED_STATUS.ACCEPTED,
      errorMessage: null,
    })

    const mappedStatus = mapGatewayStatus(req.body?.status)
    let statusUpdate = null

    if (transaction && mappedStatus) {
      statusUpdate = await paymentRepository.applyWebhookStatusWithLedger({
        transactionId: transaction.Id,
        status: mappedStatus,
        webhookPayload: req.body,
        webhookLogId: log.Id,
      })

      await riskProfileService.recordPaymentStatus({
        clientId: transaction.ClientId,
        playerId: transaction.PlayerId,
        transactionType: transaction.TransactionType,
        status: mappedStatus,
      })
    }

    let callbackAttempt = null

    if (transaction?.CallbackUrl) {
      callbackAttempt = await clientCallbackLogService.createAndDispatch({
        clientId: transaction.ClientId,
        transactionId: transaction.Id,
        referenceType: 'PAYMENT',
        referenceId: transaction.Id,
        callbackUrl: transaction.CallbackUrl,
        payload: {
          internalTransactionId: transaction.InternalTransactionId,
          gatewayTransactionId,
          status: mappedStatus || req.body?.status || null,
          webhookLogId: log.Id,
        },
      })
    }

    return {
      gatewayCode,
      gatewayId: gateway.GatewayId,
      received: true,
      processedStatus: WEBHOOK_PROCESSED_STATUS.ACCEPTED,
      webhookLogId: log.Id,
      transactionUpdated: Boolean(statusUpdate?.transaction),
      ledgerEntryId: statusUpdate?.ledgerEntry?.Id || null,
      callbackLogId: callbackAttempt?.Id || null,
      callbackStatus: callbackAttempt?.Status || null,
    }
  },
}

module.exports = { webhookService, buildWebhookSignaturePayload, mapGatewayStatus }
