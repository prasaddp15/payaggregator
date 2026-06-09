const { ledgerRepository } = require('./ledger.repository')

const ledgerService = {
  async createEntry(entry) {
    return ledgerRepository.create(entry)
  },

  async getClientBalance(clientId) {
    const inrBalance = Number(await ledgerRepository.getLatestBalance(clientId, 'INR'))
    const usdtBalance = Number(await ledgerRepository.getLatestBalance(clientId, 'USDT'))

    return {
      clientId,
      balances: [
        { currency: 'INR', availableBalance: inrBalance, holdBalance: 0 },
        { currency: 'USDT', availableBalance: usdtBalance, holdBalance: 0 },
      ],
    }
  },
}

module.exports = { ledgerService }
