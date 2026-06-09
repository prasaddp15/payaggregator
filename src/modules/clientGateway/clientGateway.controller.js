const { success } = require('../../utils/apiResponse')
const { clientGatewayRepository } = require('./clientGateway.repository')

const clientGatewayController = {
  async options(req, res) {
    return success(res, await clientGatewayRepository.options())
  },

  async list(req, res) {
    return success(res, await clientGatewayRepository.list())
  },

  async create(req, res) {
    return success(res, await clientGatewayRepository.create(req.body), 'Client gateway config created', 201)
  },

  async update(req, res) {
    const config = await clientGatewayRepository.update(req.params.id, req.body)
    if (!config) {
      const error = new Error('Client gateway config not found')
      error.statusCode = 404
      throw error
    }
    return success(res, config, 'Client gateway config updated')
  },
}

module.exports = { clientGatewayController }
