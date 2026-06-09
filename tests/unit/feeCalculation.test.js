const assert = require('node:assert/strict')
const test = require('node:test')
const { loadWithMocks } = require('../helpers/moduleMock')

test('fee calculation uses default pay-in fees when no DB config exists', async () => {
  const { module, restore } = loadWithMocks('src/modules/fee/feeCalculation.service.js', {
    'src/modules/fee/fee.repository.js': {
      feeRepository: {
        findGatewayFee: async () => null,
        findClientGatewayConfig: async () => null,
      },
    },
  })

  try {
    const result = await module.feeCalculationService.calculate({
      clientId: 1,
      gatewayId: 2,
      amount: 1000,
      transactionType: 'PAYIN',
      currency: 'INR',
    })

    assert.equal(result.gatewayFeePercent, 2)
    assert.equal(result.gatewayFeeAmount, 20)
    assert.equal(result.clientFeePercent, 3)
    assert.equal(result.clientFeeAmount, 30)
    assert.equal(result.netAmount, 970)
    assert.equal(result.ourMarginAmount, 10)
  } finally {
    restore()
  }
})

test('fee calculation applies gateway config and client fixed chargeback fee', async () => {
  const { module, restore } = loadWithMocks('src/modules/fee/feeCalculation.service.js', {
    'src/modules/fee/fee.repository.js': {
      feeRepository: {
        findGatewayFee: async () => ({ Id: 11, FeePercent: 1.5, FixedFee: 2 }),
        findClientGatewayConfig: async () => ({ Id: 22, ChargebackFee: 75 }),
      },
    },
  })

  try {
    const result = await module.feeCalculationService.calculate({
      clientId: 1,
      gatewayId: 2,
      amount: 2000,
      transactionType: 'CHARGEBACK',
      currency: 'INR',
    })

    assert.equal(result.gatewayFeeAmount, 32)
    assert.equal(result.clientFeeAmount, 75)
    assert.equal(result.fixedFeeAmount, 77)
    assert.equal(result.netAmount, 1925)
    assert.equal(result.ourMarginAmount, 43)
    assert.deepEqual(result.source, {
      gatewayFeeConfigId: 11,
      clientGatewayConfigId: 22,
    })
  } finally {
    restore()
  }
})

test('fee calculation treats payout net amount as amount plus client fee', async () => {
  const { module, restore } = loadWithMocks('src/modules/fee/feeCalculation.service.js', {
    'src/modules/fee/fee.repository.js': {
      feeRepository: {
        findGatewayFee: async () => ({ FeePercent: 0.5, FixedFee: 0 }),
        findClientGatewayConfig: async () => ({ PayoutFeePercent: 1.25 }),
      },
    },
  })

  try {
    const result = await module.feeCalculationService.calculate({
      clientId: 1,
      gatewayId: 2,
      amount: 800,
      transactionType: 'PAYOUT',
      currency: 'INR',
    })

    assert.equal(result.gatewayFeeAmount, 4)
    assert.equal(result.clientFeeAmount, 10)
    assert.equal(result.netAmount, 810)
    assert.equal(result.ourMarginAmount, 6)
  } finally {
    restore()
  }
})
