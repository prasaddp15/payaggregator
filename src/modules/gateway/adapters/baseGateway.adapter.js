class BaseGatewayAdapter {
  constructor(options = {}) {
    this.gatewayCode = options.gatewayCode
    this.gateway = options.gateway || null
    this.credentials = options.credentials || null
  }

  createPayinTransaction() {
    throw new Error('createPayinTransaction must be implemented by gateway adapter')
  }

  checkPayinStatus() {
    throw new Error('checkPayinStatus must be implemented by gateway adapter')
  }

  createPayoutTransaction() {
    throw new Error('createPayoutTransaction must be implemented by gateway adapter')
  }

  checkPayoutStatus() {
    throw new Error('checkPayoutStatus must be implemented by gateway adapter')
  }

  processWebhook() {
    throw new Error('processWebhook must be implemented by gateway adapter')
  }

  refundTransaction() {
    throw new Error('refundTransaction must be implemented by gateway adapter')
  }

  handleChargeback() {
    throw new Error('handleChargeback must be implemented by gateway adapter')
  }

  getGatewayBalance() {
    throw new Error('getGatewayBalance must be implemented by gateway adapter')
  }

  checkHealth() {
    throw new Error('checkHealth must be implemented by gateway adapter')
  }
}

module.exports = { BaseGatewayAdapter }
