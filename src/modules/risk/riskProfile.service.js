const { sha256 } = require('../../utils/hash')
const { riskProfileRepository } = require('./riskProfile.repository')

const riskProfileService = {
  async listAll() {
    return riskProfileRepository.listAll()
  },

  async listByClient(clientId) {
    return riskProfileRepository.listByClient(clientId)
  },

  async setBlocked(id, isBlocked = true) {
    const profile = await riskProfileRepository.setBlocked(id, isBlocked)
    if (!profile) {
      const error = new Error('Risk profile not found')
      error.statusCode = 404
      throw error
    }
    return profile
  },

  hashSensitiveIdentifiers(payload = {}) {
    return {
      emailHash: sha256(payload.email || payload.userEmail),
      phoneHash: sha256(payload.phone || payload.userPhone),
      deviceHash: sha256(payload.deviceId || payload.deviceHash),
      bankOrUpiHash: sha256(payload.bankAccount || payload.upi || payload.bankOrUpi),
      cryptoAddressHash: sha256(payload.cryptoAddress || payload.walletAddress),
    }
  },

  async upsertPlayerProfile(payload = {}) {
    const identifiers = this.hashSensitiveIdentifiers(payload)
    return riskProfileRepository.upsert({
      clientId: payload.clientId,
      playerId: payload.playerId || payload.userId,
      ipAddress: payload.ipAddress || null,
      riskLevel: payload.riskLevel || payload.userRiskLevel || null,
      ...identifiers,
    })
  },

  async recordPaymentStatus(payload = {}) {
    const status = String(payload.status || '').toLowerCase()
    const transactionType = String(payload.transactionType || '').toUpperCase()

    if (transactionType === 'PAYIN' && ['success', 'succeeded', 'completed'].includes(status)) {
      return riskProfileRepository.updateCounters({
        clientId: payload.clientId,
        playerId: payload.playerId,
        successfulDepositDelta: 1,
      })
    }

    if (['failed', 'failure', 'cancelled', 'canceled', 'expired'].includes(status)) {
      return riskProfileRepository.updateCounters({
        clientId: payload.clientId,
        playerId: payload.playerId,
        failedTransactionDelta: 1,
      })
    }

    return null
  },

  async recordRefund(payload = {}) {
    return riskProfileRepository.updateCounters({
      clientId: payload.clientId,
      playerId: payload.playerId,
      refundDelta: 1,
    })
  },

  async recordChargeback(payload = {}) {
    return riskProfileRepository.updateCounters({
      clientId: payload.clientId,
      playerId: payload.playerId,
      chargebackDelta: 1,
    })
  },
}

module.exports = { riskProfileService }
