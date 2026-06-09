const crypto = require('crypto')
const { PAYMENT_TRANSACTION_STATUS } = require('../../constants/status.constants')
const { feeCalculationService } = require('../fee/feeCalculation.service')
const { gatewayService } = require('../gateway/gateway.service')
const { ledgerService } = require('../ledger/ledger.service')
const { riskProfileService } = require('../risk/riskProfile.service')
const { gatewayRouterService } = require('../routing/gatewayRouter.service')
const { paymentRepository } = require('./payment.repository')

function badRequest(message) {
  const error = new Error(message)
  error.statusCode = 400
  return error
}

function insufficientFunds(message) {
  const error = new Error(message)
  error.statusCode = 422
  return error
}

function findAvailableBalance(balanceSummary, currency) {
  const normalizedCurrency = String(currency || 'INR').toUpperCase()
  const match = balanceSummary.balances.find((balance) => balance.currency === normalizedCurrency)
  return Number(match?.availableBalance || 0)
}

function serializeTransaction(transaction, extra = {}) {
  return {
    id: transaction.Id,
    internalTransactionId: transaction.InternalTransactionId,
    clientOrderId: transaction.ClientOrderId,
    gatewayTransactionId: transaction.GatewayTransactionId,
    gatewayId: transaction.GatewayId,
    playerId: transaction.PlayerId,
    transactionType: transaction.TransactionType,
    trafficType: transaction.TrafficType,
    amount: Number(transaction.Amount),
    currency: transaction.Currency,
    status: transaction.Status,
    gatewayFeePercent: Number(transaction.GatewayFeePercent),
    gatewayFeeAmount: Number(transaction.GatewayFeeAmount),
    clientFeePercent: Number(transaction.ClientFeePercent),
    clientFeeAmount: Number(transaction.ClientFeeAmount),
    fixedFeeAmount: Number(transaction.FixedFeeAmount),
    taxAmount: Number(transaction.TaxAmount),
    netAmount: Number(transaction.NetAmount),
    ourMarginAmount: Number(transaction.OurMarginAmount),
    callbackUrl: transaction.CallbackUrl,
    redirectUrl: transaction.RedirectUrl,
    createdAt: transaction.CreatedAt,
    updatedAt: transaction.UpdatedAt,
    ...extra,
  }
}

const paymentAggregatorService = {
  async createPayin(payload, clientAuth, idempotencyKey) {
    const clientId = Number(clientAuth?.clientId || payload.clientId)
    const clientOrderId = payload.clientOrderId || payload.orderId
    const playerId = payload.playerId || payload.userId

    if (!clientId) throw badRequest('ClientId is required')
    if (!clientOrderId) throw badRequest('ClientOrderId is required')
    if (!playerId) throw badRequest('PlayerId is required')
    if (!payload.amount || Number(payload.amount) <= 0) throw badRequest('Amount must be greater than zero')

    await riskProfileService.upsertPlayerProfile({
      ...payload,
      clientId,
      playerId,
    })

    const existing = await paymentRepository.findByClientOrder({
      clientId,
      clientOrderId,
      transactionType: 'PAYIN',
    })

    if (existing) {
      return serializeTransaction(existing, { duplicatedByClientOrderId: true, clientAuth })
    }

    const route = await gatewayRouterService.selectGateway({
      clientId,
      playerId,
      transactionType: 'PAYIN',
      amount: payload.amount,
      currency: payload.currency,
      trafficType: payload.trafficType,
      isFTD: payload.isFTD,
      isFirstTimeDeposit: payload.isFirstTimeDeposit,
      isTrusted: payload.isTrusted,
      trustedUser: payload.trustedUser,
      riskLevel: payload.riskLevel,
      userRiskLevel: payload.userRiskLevel,
    })

    const fees = await feeCalculationService.calculate({
      clientId,
      gatewayId: route.gatewayId,
      amount: payload.amount,
      transactionType: 'PAYIN',
      currency: payload.currency,
      trafficType: route.context.trafficType,
    })

    const internalTransactionId = `payin_${crypto.randomUUID()}`
    const gateway = await gatewayService.getById(route.gatewayId)
    const gatewayAdapter = await gatewayService.getAdapterForGateway(gateway, payload.environment || 'Sandbox')
    const gatewayResponse = await gatewayAdapter.createPayinTransaction({
      ...payload,
      internalTransactionId,
      gatewayCode: route.gatewayCode,
    })

    const transaction = await paymentRepository.create({
      clientId,
      gatewayId: route.gatewayId,
      clientOrderId,
      idempotencyKey,
      internalTransactionId,
      gatewayTransactionId: gatewayResponse.gatewayTransactionId,
      playerId,
      transactionType: 'PAYIN',
      trafficType: route.context.trafficType,
      amount: payload.amount,
      currency: route.context.currency,
      status: PAYMENT_TRANSACTION_STATUS.CREATED,
      gatewayFeePercent: fees.gatewayFeePercent,
      gatewayFeeAmount: fees.gatewayFeeAmount,
      clientFeePercent: fees.clientFeePercent,
      clientFeeAmount: fees.clientFeeAmount,
      fixedFeeAmount: fees.fixedFeeAmount || 0,
      taxAmount: fees.taxAmount || 0,
      netAmount: fees.netAmount,
      ourMarginAmount: fees.ourMarginAmount,
      callbackUrl: payload.callbackUrl,
      redirectUrl: payload.redirectUrl,
      gatewayResponseJson: gatewayResponse,
    })

    return serializeTransaction(transaction, {
      idempotencyKey,
      gatewayCode: route.gatewayCode,
      routingDecisionLogId: route.routingDecisionLogId,
      paymentUrl: gatewayResponse.paymentUrl,
      fees,
      clientAuth,
    })
  },

  async createPayout(payload, clientAuth, idempotencyKey) {
    const clientId = Number(clientAuth?.clientId || payload.clientId)
    const clientOrderId = payload.clientOrderId || payload.orderId
    const playerId = payload.playerId || payload.userId

    if (!clientId) throw badRequest('ClientId is required')
    if (!clientOrderId) throw badRequest('ClientOrderId is required')
    if (!playerId) throw badRequest('PlayerId is required')
    if (!payload.amount || Number(payload.amount) <= 0) throw badRequest('Amount must be greater than zero')

    await riskProfileService.upsertPlayerProfile({
      ...payload,
      clientId,
      playerId,
    })

    const existing = await paymentRepository.findByClientOrder({
      clientId,
      clientOrderId,
      transactionType: 'PAYOUT',
    })

    if (existing) {
      return serializeTransaction(existing, { duplicatedByClientOrderId: true, clientAuth })
    }

    const route = await gatewayRouterService.selectGateway({
      clientId,
      playerId,
      transactionType: 'PAYOUT',
      amount: payload.amount,
      currency: payload.currency,
      trafficType: payload.trafficType,
      isTrusted: payload.isTrusted,
      trustedUser: payload.trustedUser,
      riskLevel: payload.riskLevel,
      userRiskLevel: payload.userRiskLevel,
    })

    const fees = await feeCalculationService.calculate({
      clientId,
      gatewayId: route.gatewayId,
      amount: payload.amount,
      transactionType: 'PAYOUT',
      currency: payload.currency,
      trafficType: route.context.trafficType,
    })

    const balanceSummary = await ledgerService.getClientBalance(clientId)
    const availableBalance = findAvailableBalance(balanceSummary, route.context.currency)
    const requiredBalance = Number(fees.netAmount || 0)

    if (availableBalance < requiredBalance) {
      throw insufficientFunds(`Insufficient ${route.context.currency} balance for payout. Available ${availableBalance}, required ${requiredBalance}`)
    }

    const internalTransactionId = `payout_${crypto.randomUUID()}`
    const gateway = await gatewayService.getById(route.gatewayId)
    const gatewayAdapter = await gatewayService.getAdapterForGateway(gateway, payload.environment || 'Sandbox')
    const gatewayResponse = await gatewayAdapter.createPayoutTransaction({
      ...payload,
      internalTransactionId,
      gatewayCode: route.gatewayCode,
    })

    const transaction = await paymentRepository.create({
      clientId,
      gatewayId: route.gatewayId,
      clientOrderId,
      idempotencyKey,
      internalTransactionId,
      gatewayTransactionId: gatewayResponse.gatewayTransactionId,
      playerId,
      transactionType: 'PAYOUT',
      trafficType: route.context.trafficType,
      amount: payload.amount,
      currency: route.context.currency,
      status: PAYMENT_TRANSACTION_STATUS.CREATED,
      gatewayFeePercent: fees.gatewayFeePercent,
      gatewayFeeAmount: fees.gatewayFeeAmount,
      clientFeePercent: fees.clientFeePercent,
      clientFeeAmount: fees.clientFeeAmount,
      fixedFeeAmount: fees.fixedFeeAmount || 0,
      taxAmount: fees.taxAmount || 0,
      netAmount: fees.netAmount,
      ourMarginAmount: fees.ourMarginAmount,
      callbackUrl: payload.callbackUrl,
      redirectUrl: payload.redirectUrl,
      gatewayResponseJson: gatewayResponse,
    })

    return serializeTransaction(transaction, {
      idempotencyKey,
      gatewayCode: route.gatewayCode,
      routingDecisionLogId: route.routingDecisionLogId,
      fees,
      clientAuth,
    })
  },

  async getStatus(transactionId, transactionType) {
    const transaction = await paymentRepository.findByIdOrInternalTransactionId(transactionId, transactionType)
    if (!transaction) {
      const error = new Error('Transaction not found')
      error.statusCode = 404
      throw error
    }
    return serializeTransaction(transaction)
  },
}

module.exports = { paymentAggregatorService }
