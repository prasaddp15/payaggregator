const assert = require('node:assert/strict')
const test = require('node:test')
const { loadWithMocks } = require('../helpers/moduleMock')

test('ledger balance returns INR and USDT latest balances', async () => {
  const calls = []
  const { module, restore } = loadWithMocks('src/modules/ledger/ledger.service.js', {
    'src/modules/ledger/ledger.repository.js': {
      ledgerRepository: {
        getLatestBalance: async (clientId, currency) => {
          calls.push({ clientId, currency })
          return currency === 'INR' ? 1250.75 : 42.12345678
        },
      },
    },
  })

  try {
    const balance = await module.ledgerService.getClientBalance(77)

    assert.equal(balance.clientId, 77)
    assert.deepEqual(calls, [
      { clientId: 77, currency: 'INR' },
      { clientId: 77, currency: 'USDT' },
    ])
    assert.deepEqual(balance.balances, [
      { currency: 'INR', availableBalance: 1250.75, holdBalance: 0 },
      { currency: 'USDT', availableBalance: 42.12345678, holdBalance: 0 },
    ])
  } finally {
    restore()
  }
})
