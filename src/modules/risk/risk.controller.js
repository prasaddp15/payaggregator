const { success } = require('../../utils/apiResponse')
const { asyncHandler } = require('../../utils/asyncHandler')
const { riskProfileService } = require('./riskProfile.service')

const riskController = {
  list: asyncHandler(async (req, res) => success(res, await riskProfileService.listAll())),
  block: asyncHandler(async (req, res) => {
    const isBlocked = req.body?.isBlocked ?? true
    return success(res, await riskProfileService.setBlocked(req.params.id, isBlocked), isBlocked ? 'Risk profile blocked' : 'Risk profile unblocked')
  }),
}

module.exports = { riskController }
