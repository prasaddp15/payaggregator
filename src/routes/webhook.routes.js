const { Router } = require('express')
const { webhookController } = require('../modules/webhook/webhook.controller')

const webhookRoutes = Router()

webhookRoutes.post('/:gatewayCode', webhookController.processGatewayWebhook)

module.exports = { webhookRoutes }
