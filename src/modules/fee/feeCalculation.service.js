const { feeRepository } = require('./fee.repository')

const defaultGatewayFeePercent = {
  PAYIN: 2,
  PAYOUT: 0.75,
  SETTLEMENT: 0,
  REFUND: 0,
  CHARGEBACK: 0,
}

const defaultClientFeePercent = {
  PAYIN: 3,
  PAYOUT: 1.25,
  SETTLEMENT: 0.5,
  REFUND: 0,
  CHARGEBACK: 0,
}

function money(value) {
  return Number(Number(value || 0).toFixed(2))
}

function percentAmount(amount, percent) {
  return money((Number(amount || 0) * Number(percent || 0)) / 100)
}

function getClientFeePercent(config, transactionType) {
  if (!config) return defaultClientFeePercent[transactionType] || 0

  const map = {
    PAYIN: config.PayinFeePercent,
    PAYOUT: config.PayoutFeePercent,
    SETTLEMENT: config.SettlementFeePercent,
  }

  return Number(map[transactionType] ?? defaultClientFeePercent[transactionType] ?? 0)
}

function getClientFixedFee(config, transactionType) {
  if (!config) return 0

  const map = {
    REFUND: config.RefundFee,
    CHARGEBACK: config.ChargebackFee,
  }

  return Number(map[transactionType] || 0)
}

const feeCalculationService = {
  async calculate(context) {
    const transactionType = String(context.transactionType || 'PAYIN').toUpperCase()
    const currency = String(context.currency || 'INR').toUpperCase()
    const grossAmount = money(context.amount)

    const [gatewayFee, clientConfig] = await Promise.all([
      context.gatewayId
        ? feeRepository.findGatewayFee({
            gatewayId: context.gatewayId,
            transactionType,
            currency,
            trafficType: context.trafficType,
          })
        : null,
      context.clientId && context.gatewayId
        ? feeRepository.findClientGatewayConfig({
            clientId: context.clientId,
            gatewayId: context.gatewayId,
          })
        : null,
    ])

    const gatewayFeePercent = Number(gatewayFee?.FeePercent ?? defaultGatewayFeePercent[transactionType] ?? 0)
    const gatewayFixedFee = Number(gatewayFee?.FixedFee ?? 0)
    const gatewayFeeAmount = money(percentAmount(grossAmount, gatewayFeePercent) + gatewayFixedFee)

    const clientFeePercent = getClientFeePercent(clientConfig, transactionType)
    const clientFixedFee = getClientFixedFee(clientConfig, transactionType)
    const clientFeeAmount = money(percentAmount(grossAmount, clientFeePercent) + clientFixedFee)

    const taxAmount = money(context.taxAmount || 0)
    const fixedFeeAmount = money(gatewayFixedFee + clientFixedFee)
    const netAmount = transactionType === 'PAYOUT'
      ? money(grossAmount + clientFeeAmount + taxAmount)
      : money(grossAmount - clientFeeAmount - taxAmount)
    const ourMarginAmount = money(clientFeeAmount - gatewayFeeAmount)

    return {
      transactionType,
      currency,
      trafficType: context.trafficType || null,
      clientId: context.clientId || null,
      gatewayId: context.gatewayId || null,
      grossAmount,
      gatewayFeePercent,
      gatewayFeeAmount,
      gatewayFixedFee: money(gatewayFixedFee),
      clientFeePercent,
      clientFeeAmount,
      clientFixedFee: money(clientFixedFee),
      fixedFeeAmount,
      taxAmount,
      netAmount,
      ourMarginAmount,
      finalSettlementAmount: netAmount,
      source: {
        gatewayFeeConfigId: gatewayFee?.Id || null,
        clientGatewayConfigId: clientConfig?.Id || null,
      },
    }
  },
}

module.exports = { feeCalculationService }
