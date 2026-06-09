const { success } = require('../../utils/apiResponse')
const { chargebackService } = require('./chargeback.service')

const chargebackController = {
  async list(req, res) {
    return success(res, await chargebackService.list())
  },
  async create(req, res) {
    return success(res, await chargebackService.create(req.body, req.admin?.id), 'Chargeback created', 201)
  },
}

module.exports = { chargebackController }
