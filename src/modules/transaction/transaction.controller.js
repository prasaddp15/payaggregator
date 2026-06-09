const { transactionService } = require('./transaction.service')
const { success } = require('../../utils/apiResponse')
const { asyncHandler } = require('../../utils/asyncHandler')

const transactionController = {
  list: asyncHandler(async (req, res) => {
    return success(res, await transactionService.list(req.query))
  }),

  listPayin: asyncHandler(async (req, res) => {
    return success(res, await transactionService.list(req.query, 'PAYIN'))
  }),

  listPayout: asyncHandler(async (req, res) => {
    return success(res, await transactionService.list(req.query, 'PAYOUT'))
  }),

  getById: asyncHandler(async (req, res) => {
    return success(res, await transactionService.getById(req.params.id))
  }),

  statusCheck: asyncHandler(async (req, res) => {
    return success(res, await transactionService.statusCheck(req.params.id), 'Transaction status checked')
  }),
}

module.exports = { transactionController }
