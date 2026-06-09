const { asyncHandler } = require('../../utils/asyncHandler')
const { success } = require('../../utils/apiResponse')
const { paymentAggregatorService } = require('./paymentAggregator.service')

const paymentController = {
  createPayin: asyncHandler(async (req, res) => {
    const result = await paymentAggregatorService.createPayin(req.body, req.clientAuth, req.idempotencyKey)
    return success(res, result, 'Pay-in transaction initialized', 201)
  }),

  getPayinStatus: asyncHandler(async (req, res) => {
    const result = await paymentAggregatorService.getStatus(req.params.transactionId, 'PAYIN')
    return success(res, result)
  }),

  createPayout: asyncHandler(async (req, res) => {
    const result = await paymentAggregatorService.createPayout(req.body, req.clientAuth, req.idempotencyKey)
    return success(res, result, 'Payout transaction initialized', 201)
  }),

  getPayoutStatus: asyncHandler(async (req, res) => {
    const result = await paymentAggregatorService.getStatus(req.params.transactionId, 'PAYOUT')
    return success(res, result)
  }),
}

module.exports = { paymentController }
