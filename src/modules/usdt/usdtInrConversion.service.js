const usdtInrConversionService = {
  calculate({ usdtAmount, inrRate, conversionFee = 0 }) {
    const grossInr = Number(usdtAmount || 0) * Number(inrRate || 0)
    return {
      grossInr: Number(grossInr.toFixed(2)),
      conversionFee: Number(Number(conversionFee || 0).toFixed(2)),
      netInr: Number((grossInr - Number(conversionFee || 0)).toFixed(2)),
    }
  },
}

module.exports = { usdtInrConversionService }
