const crypto = require('crypto')
const { CHARGEBACK_STATUS, PAYMENT_TRANSACTION_STATUS, REFUND_STATUS } = require('../../../constants/status.constants')
const { BaseGatewayAdapter } = require('./baseGateway.adapter')

class MockGatewayAdapter extends BaseGatewayAdapter {
  async createPayinTransaction(payload) {
    return {
      gatewayTransactionId: `gw_${crypto.randomUUID()}`,
      paymentUrl: 'https://sandbox.oneroute.local/pay/mock',
      status: PAYMENT_TRANSACTION_STATUS.PENDING,
      payload,
    }
  }

  async checkPayinStatus(gatewayTransactionId) {
    return { gatewayTransactionId, status: PAYMENT_TRANSACTION_STATUS.PENDING }
  }

  async createPayoutTransaction(payload) {
    return {
      gatewayTransactionId: `gw_payout_${crypto.randomUUID()}`,
      status: PAYMENT_TRANSACTION_STATUS.PROCESSING,
      payload,
    }
  }

  async checkPayoutStatus(gatewayTransactionId) {
    return { gatewayTransactionId, status: PAYMENT_TRANSACTION_STATUS.PROCESSING }
  }

  async processWebhook(payload) {
    return { isValid: true, payload }
  }

  async refundTransaction(payload) {
    return { refundId: `refund_${crypto.randomUUID()}`, status: REFUND_STATUS.PENDING, payload }
  }

  async handleChargeback(payload) {
    return { chargebackId: `cb_${crypto.randomUUID()}`, status: CHARGEBACK_STATUS.CREATED, payload }
  }

  async getGatewayBalance(payload = {}) {
    return {
      gatewayCode: payload.gatewayCode || 'mock',
      currency: payload.currency || 'INR',
      availableBalance: 10000000,
      holdBalance: 0,
      checkedAt: new Date().toISOString(),
    }
  }

  async checkHealth(payload = {}) {
    return {
      gatewayCode: payload.gatewayCode || this.gatewayCode || 'mock',
      transactionType: payload.transactionType || 'PAYIN',
      successCount: 98,
      failureCount: 2,
      successRate: 98,
      averageResponseMs: 180,
      isHealthy: true,
      checkedAt: new Date().toISOString(),
      credentialLoaded: Boolean(this.credentials),
    }
  }
}

module.exports = { MockGatewayAdapter }
