const { MockGatewayAdapter } = require('./mockGateway.adapter')

const adapterRegistry = new Map()

function normalizeGatewayCode(gatewayCode) {
  return String(gatewayCode || '').trim().toLowerCase()
}

function registerGatewayAdapter(gatewayCode, AdapterClass) {
  adapterRegistry.set(normalizeGatewayCode(gatewayCode), AdapterClass)
}

function getGatewayAdapter(gatewayCode, options = {}) {
  const normalizedCode = normalizeGatewayCode(gatewayCode)
  const AdapterClass = adapterRegistry.get(normalizedCode) || adapterRegistry.get('*')

  if (!AdapterClass) {
    const error = new Error(`Gateway adapter is not registered for ${gatewayCode}`)
    error.statusCode = 501
    throw error
  }

  return new AdapterClass({ gatewayCode: normalizedCode, ...options })
}

function listRegisteredGatewayAdapters() {
  return Array.from(adapterRegistry.keys()).filter((code) => code !== '*')
}

registerGatewayAdapter('*', MockGatewayAdapter)
registerGatewayAdapter('stripe', MockGatewayAdapter)
registerGatewayAdapter('nuvei', MockGatewayAdapter)
registerGatewayAdapter('paydo', MockGatewayAdapter)
registerGatewayAdapter('checkout', MockGatewayAdapter)

module.exports = {
  getGatewayAdapter,
  registerGatewayAdapter,
  listRegisteredGatewayAdapters,
}
