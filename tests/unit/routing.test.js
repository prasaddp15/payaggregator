const assert = require('node:assert/strict')
const test = require('node:test')
const { loadWithMocks } = require('../helpers/moduleMock')

test('traffic type detection honors explicit normalized traffic type', async () => {
  const { module, restore } = loadWithMocks('src/modules/routing/gatewayRouter.service.js', {
    'src/modules/routing/routingRule.repository.js': {
      routingRuleRepository: {
        findPlayerRiskContext: async () => {
          throw new Error('risk lookup should not run for explicit traffic type')
        },
      },
    },
  })

  try {
    assert.equal(await module.detectTrafficType({ trafficType: 'chargebackRisk' }), 'CHARGEBACK_RISK')
    assert.equal(module.normalizeTrafficType('HighRisk'), 'HIGH_RISK')
  } finally {
    restore()
  }
})

test('traffic type detection promotes blocked and repeat chargeback users', async () => {
  const { module, restore } = loadWithMocks('src/modules/routing/gatewayRouter.service.js', {
    'src/modules/routing/routingRule.repository.js': {
      routingRuleRepository: {
        findPlayerRiskContext: async () => ({
          IsBlocked: true,
          RiskLevel: 'LowRisk',
          ChargebackCount: 0,
          SuccessfulDepositCount: 10,
          FailedTransactionCount: 0,
        }),
      },
    },
  })

  try {
    assert.equal(await module.detectTrafficType({ clientId: 1, playerId: 'p1' }), 'CHARGEBACK_RISK')
  } finally {
    restore()
  }
})

test('gateway router selects matching rule and logs decision', async () => {
  const decisions = []
  const { module, restore } = loadWithMocks('src/modules/routing/gatewayRouter.service.js', {
    'src/modules/routing/routingRule.repository.js': {
      routingRuleRepository: {
        findPlayerRiskContext: async () => ({ SuccessfulDepositCount: 3, FailedTransactionCount: 0 }),
        findEligible: async (context) => {
          assert.equal(context.trafficType, 'TRUSTED')
          return {
            RoutingRuleId: 50,
            RoutingPriority: 1,
            IsFallbackAllowed: true,
            GatewayId: 7,
            GatewayCode: 'mock',
            GatewayName: 'Mock Gateway',
          }
        },
        findDefaultEligible: async () => null,
        createDecisionLog: async (payload) => {
          decisions.push(payload)
          return { Id: 99 }
        },
      },
    },
  })

  try {
    const result = await module.gatewayRouterService.selectGateway({
      clientId: 1,
      playerId: 'trusted-player',
      transactionType: 'payin',
      currency: 'inr',
      amount: 100,
    })

    assert.equal(result.gatewayId, 7)
    assert.equal(result.routingRuleId, 50)
    assert.equal(result.routingDecisionLogId, 99)
    assert.equal(result.context.trafficType, 'TRUSTED')
    assert.equal(decisions[0].decisionStatus, 'RuleMatched')
  } finally {
    restore()
  }
})

test('gateway router throws 422 and logs when no route is available', async () => {
  const decisions = []
  const { module, restore } = loadWithMocks('src/modules/routing/gatewayRouter.service.js', {
    'src/modules/routing/routingRule.repository.js': {
      routingRuleRepository: {
        findPlayerRiskContext: async () => null,
        findEligible: async () => null,
        findDefaultEligible: async () => null,
        createDecisionLog: async (payload) => {
          decisions.push(payload)
          return { Id: 1 }
        },
      },
    },
  })

  try {
    await assert.rejects(
      () => module.gatewayRouterService.selectGateway({ clientId: 1, playerId: 'new', amount: 100 }),
      (error) => error.statusCode === 422 && /No eligible gateway/.test(error.message)
    )
    assert.equal(decisions[0].decisionStatus, 'NoGateway')
  } finally {
    restore()
  }
})
