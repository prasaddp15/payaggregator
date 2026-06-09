const { routingRuleRepository } = require('./routingRule.repository')

function normalizeTrafficType(value) {
  const input = String(value || 'NORMAL').trim().toUpperCase()
  const map = {
    NORMAL: 'NORMAL',
    FTD: 'FTD',
    TRUSTED: 'TRUSTED',
    HIGHRISK: 'HIGH_RISK',
    HIGH_RISK: 'HIGH_RISK',
    CHARGEBACKRISK: 'CHARGEBACK_RISK',
    CHARGEBACK_RISK: 'CHARGEBACK_RISK',
  }
  return map[input] || 'NORMAL'
}

function hasExplicitTrafficType(value) {
  return Boolean(value && String(value).trim())
}

function normalizeRiskLevel(value) {
  return String(value || '').replace(/[_\s-]/g, '').toUpperCase()
}

async function detectTrafficType(context) {
  if (hasExplicitTrafficType(context.trafficType)) {
    return normalizeTrafficType(context.trafficType)
  }

  if (context.isFTD || context.isFirstTimeDeposit) return 'FTD'
  if (context.isTrusted || context.trustedUser) return 'TRUSTED'

  const riskContext = await routingRuleRepository.findPlayerRiskContext({
    clientId: context.clientId,
    playerId: context.playerId,
  })

  const riskLevel = normalizeRiskLevel(context.riskLevel || context.userRiskLevel || riskContext?.RiskLevel)

  if (riskContext?.IsBlocked || riskLevel === 'REPEATCHARGEBACK' || Number(riskContext?.ChargebackCount || 0) > 0) {
    return 'CHARGEBACK_RISK'
  }

  if (riskLevel === 'HIGHRISK' || Number(riskContext?.FailedTransactionCount || 0) >= 5) {
    return 'HIGH_RISK'
  }

  if (riskLevel === 'TRUSTED' || Number(riskContext?.SuccessfulDepositCount || 0) >= 3) {
    return 'TRUSTED'
  }

  if (!riskContext || Number(riskContext.SuccessfulDepositCount || 0) === 0) {
    return 'FTD'
  }

  return 'NORMAL'
}

async function logRoutingDecision(payload) {
  try {
    return await routingRuleRepository.createDecisionLog(payload)
  } catch {
    return null
  }
}

const gatewayRouterService = {
  async selectGateway(context) {
    const detectedTrafficType = await detectTrafficType(context)
    const normalizedContext = {
      ...context,
      transactionType: String(context.transactionType || 'PAYIN').toUpperCase(),
      currency: String(context.currency || 'INR').toUpperCase(),
      trafficType: detectedTrafficType,
      amount: Number(context.amount || 0),
    }

    const ruleMatch = await routingRuleRepository.findEligible(normalizedContext)
    const defaultMatch = ruleMatch || (await routingRuleRepository.findDefaultEligible(normalizedContext))

    if (!defaultMatch) {
      await logRoutingDecision({
        clientId: normalizedContext.clientId,
        playerId: normalizedContext.playerId,
        transactionType: normalizedContext.transactionType,
        currency: normalizedContext.currency,
        amount: normalizedContext.amount,
        requestedTrafficType: context.trafficType || null,
        detectedTrafficType,
        decisionStatus: 'NoGateway',
        decisionReason: 'No eligible gateway found for this transaction',
      })

      const error = new Error('No eligible gateway found for this transaction')
      error.statusCode = 422
      throw error
    }

    const decisionLog = await logRoutingDecision({
      clientId: normalizedContext.clientId,
      playerId: normalizedContext.playerId,
      transactionType: normalizedContext.transactionType,
      currency: normalizedContext.currency,
      amount: normalizedContext.amount,
      requestedTrafficType: context.trafficType || null,
      detectedTrafficType,
      routingRuleId: defaultMatch.RoutingRuleId,
      gatewayId: defaultMatch.GatewayId,
      gatewayCode: defaultMatch.GatewayCode,
      isFallback: !ruleMatch,
      decisionStatus: ruleMatch ? 'RuleMatched' : 'FallbackMatched',
      decisionReason: ruleMatch ? 'Matched active routing rule' : 'Used default eligible gateway fallback',
    })

    return {
      gatewayId: defaultMatch.GatewayId,
      gatewayCode: defaultMatch.GatewayCode,
      gatewayName: defaultMatch.GatewayName,
      priority: defaultMatch.RoutingPriority,
      routingRuleId: defaultMatch.RoutingRuleId,
      routingDecisionLogId: decisionLog?.Id || null,
      fallbackAllowed: Boolean(defaultMatch.IsFallbackAllowed),
      context: normalizedContext,
    }
  },
}

module.exports = { gatewayRouterService, detectTrafficType, normalizeTrafficType }
