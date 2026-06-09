const { success } = require('../../utils/apiResponse')
const { gatewayService } = require('./gateway.service')

const gatewayController = {
  async list(req, res) {
    return success(res, await gatewayService.list())
  },
  async create(req, res) {
    return success(res, await gatewayService.create(req.body), 'Gateway created', 201)
  },
  async getById(req, res) {
    return success(res, await gatewayService.getById(req.params.id))
  },
  async update(req, res) {
    return success(res, await gatewayService.update(req.params.id, req.body), 'Gateway updated')
  },
  async updateStatus(req, res) {
    return success(res, await gatewayService.updateStatus(req.params.id, req.body), 'Gateway status updated')
  },
  async saveCredentials(req, res) {
    return success(res, await gatewayService.saveCredentials(req.params.id, req.body), 'Gateway credentials saved')
  },
  async updateCredentials(req, res) {
    return success(res, await gatewayService.updateCredentials(req.params.id, req.body), 'Gateway credentials updated')
  },
  async getBalance(req, res) {
    return success(res, await gatewayService.getBalance(req.params.id, req.query))
  },
  async checkHealth(req, res) {
    return success(res, await gatewayService.checkHealth(req.params.id, req.body), 'Gateway health checked')
  },
  async listHealth(req, res) {
    return success(res, await gatewayService.listHealth(req.params.id, req.query))
  },
  async listAdapters(req, res) {
    return success(res, await gatewayService.listRegisteredAdapters())
  },
  async remove(req, res) {
    return success(res, await gatewayService.remove(req.params.id), 'Gateway deleted')
  },
}

module.exports = { gatewayController }
