const { success } = require('../../utils/apiResponse')
const { refundService } = require('./refund.service')

const refundController = {
  async list(req, res) {
    return success(res, await refundService.list())
  },
  async create(req, res) {
    return success(res, await refundService.create(req.body, req.admin?.id), 'Refund requested', 201)
  },
}

module.exports = { refundController }
