const { success } = require('../../utils/apiResponse')
const { asyncHandler } = require('../../utils/asyncHandler')
const { clientCallbackLogService } = require('./clientCallbackLog.service')

const clientCallbackLogController = {
  listPending: asyncHandler(async (req, res) => {
    return success(res, await clientCallbackLogService.listPending(Math.min(Number(req.query.limit || 100), 500)))
  }),

  retryPending: asyncHandler(async (req, res) => {
    return success(res, await clientCallbackLogService.retryPending(Math.min(Number(req.body?.limit || 50), 100)), 'Callback retry completed')
  }),
}

module.exports = { clientCallbackLogController }

