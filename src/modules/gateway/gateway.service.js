const { decryptText, encryptText } = require('../../config/encryption')
const { getGatewayAdapter, listRegisteredGatewayAdapters } = require('./adapters/gatewayAdapter.registry')
const { gatewayRepository } = require('./gateway.repository')

function notFound(message) {
  const error = new Error(message)
  error.statusCode = 404
  return error
}

const gatewayService = {
  async list() {
    return gatewayRepository.list()
  },
  async create(payload) {
    return gatewayRepository.create(payload)
  },
  async getById(id) {
    const gateway = await gatewayRepository.findById(id)
    if (!gateway) throw notFound('Gateway not found')
    return gateway
  },
  async update(id, payload) {
    const gateway = await gatewayRepository.update(id, payload)
    if (!gateway) throw notFound('Gateway not found')
    return gateway
  },
  async updateStatus(id, payload) {
    const gateway = await gatewayRepository.updateStatus(id, Boolean(payload.isActive))
    if (!gateway) throw notFound('Gateway not found')
    return gateway
  },
  async saveCredentials(id, payload = {}) {
    await this.getById(id)
    return gatewayRepository.saveCredentials(id, {
      ...payload,
      apiKeyEncrypted: encryptText(payload.apiKey),
      secretKeyEncrypted: encryptText(payload.secretKey),
      webhookSecretEncrypted: encryptText(payload.webhookSecret),
    })
  },
  async updateCredentials(id, payload = {}) {
    await this.getById(id)
    return gatewayRepository.updateCredentials(id, {
      ...payload,
      apiKeyEncrypted: encryptText(payload.apiKey),
      secretKeyEncrypted: encryptText(payload.secretKey),
      webhookSecretEncrypted: encryptText(payload.webhookSecret),
    })
  },
  async remove(id) {
    const gateway = await gatewayRepository.deactivate(id)
    if (!gateway) throw notFound('Gateway not found')
    return { ...gateway, deleted: false, deactivated: true }
  },
  async getBalance(id, query = {}) {
    const gateway = await this.getById(id)
    const adapter = await this.getAdapterForGateway(gateway, query.environment || 'Sandbox')
    return adapter.getGatewayBalance({
      gatewayId: gateway.Id,
      gatewayCode: gateway.Code,
      currency: query.currency || 'INR',
    })
  },
  async getDecryptedCredential(gatewayId, environment = 'Sandbox') {
    const credential = await gatewayRepository.findActiveCredential(gatewayId, environment)
    if (!credential) return null

    return {
      id: credential.Id,
      gatewayId: credential.GatewayId,
      merchantId: credential.MerchantId,
      environment: credential.Environment,
      apiKey: decryptText(credential.ApiKeyEncrypted),
      secretKey: decryptText(credential.SecretKeyEncrypted),
      webhookSecret: decryptText(credential.WebhookSecretEncrypted),
    }
  },
  async getAdapterForGateway(gateway, environment = 'Sandbox') {
    const credentials = await this.getDecryptedCredential(gateway.Id, environment)
    return getGatewayAdapter(gateway.Code, {
      gateway,
      credentials,
      environment,
    })
  },
  async checkHealth(id, payload = {}) {
    const gateway = await this.getById(id)
    const transactionType = payload.transactionType || 'PAYIN'
    const adapter = await this.getAdapterForGateway(gateway, payload.environment || 'Sandbox')
    const health = await adapter.checkHealth({
      gatewayId: gateway.Id,
      gatewayCode: gateway.Code,
      transactionType,
    })
    const log = await gatewayRepository.createHealthLog({
      gatewayId: gateway.Id,
      transactionType,
      successCount: health.successCount,
      failureCount: health.failureCount,
      successRate: health.successRate,
      averageResponseMs: health.averageResponseMs,
      isHealthy: health.isHealthy,
    })

    return {
      ...health,
      healthLogId: log.Id,
    }
  },
  async listHealth(id, query = {}) {
    await this.getById(id)
    return gatewayRepository.listHealthLogs(id, Math.min(Number(query.limit || 20), 100))
  },
  async listRegisteredAdapters() {
    return listRegisteredGatewayAdapters()
  },
}

module.exports = { gatewayService }
