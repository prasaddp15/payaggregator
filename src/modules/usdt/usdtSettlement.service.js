const usdtSettlementService = {
  calculatePayable({ requestedAmount, conversionRate, networkFee = 0 }) {
    const usdtAmount = Number(requestedAmount || 0) / Number(conversionRate || 1)
    return {
      usdtAmount: Number(usdtAmount.toFixed(8)),
      networkFee: Number(networkFee || 0),
      finalUsdtPayable: Number((usdtAmount - Number(networkFee || 0)).toFixed(8)),
    }
  },
}

module.exports = { usdtSettlementService }
