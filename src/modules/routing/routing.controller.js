const { success } = require('../../utils/apiResponse')
const { routingRuleRepository } = require('./routingRule.repository')

const routingController = {
  async listRules(req, res) {
    return success(res, await routingRuleRepository.list())
  },
  async createRule(req, res) {
    return success(res, await routingRuleRepository.create(req.body), 'Routing rule created', 201)
  },
  async updateRule(req, res) {
    const rule = await routingRuleRepository.update(req.params.id, req.body)
    if (!rule) {
      const error = new Error('Routing rule not found')
      error.statusCode = 404
      throw error
    }
    return success(res, rule, 'Routing rule updated')
  },
  async deleteRule(req, res) {
    const rule = await routingRuleRepository.deactivate(req.params.id)
    if (!rule) {
      const error = new Error('Routing rule not found')
      error.statusCode = 404
      throw error
    }
    return success(res, { ...rule, deactivated: true }, 'Routing rule deleted')
  },
}

module.exports = { routingController }
