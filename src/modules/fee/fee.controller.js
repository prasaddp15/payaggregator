const { success } = require('../../utils/apiResponse')
const { feeRepository } = require('./fee.repository')

const feeController = {
  async listGatewayFees(req, res) {
    return success(res, await feeRepository.listGatewayFees())
  },

  async createGatewayFee(req, res) {
    return success(res, await feeRepository.createGatewayFee(req.body), 'Gateway fee created', 201)
  },

  async updateGatewayFee(req, res) {
    const fee = await feeRepository.updateGatewayFee(req.params.id, req.body)
    if (!fee) {
      const error = new Error('Gateway fee not found')
      error.statusCode = 404
      throw error
    }
    return success(res, fee, 'Gateway fee updated')
  },
}

module.exports = { feeController }
