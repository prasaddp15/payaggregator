const { WEBHOOK_PROCESSED_STATUS } = require('../../constants/status.constants')
const { success } = require('../../utils/apiResponse')
const { asyncHandler } = require('../../utils/asyncHandler')
const { webhookService } = require('./webhook.service')

const webhookController = {
  processGatewayWebhook: asyncHandler(async (req, res) => success(res, await webhookService.processGatewayWebhook(req))),
  clientStatusUpdate(req, res) {
    return success(res, {
      received: true,
      processedStatus: WEBHOOK_PROCESSED_STATUS.ACCEPTED,
      referenceId: req.body.referenceId || req.body.transactionId || null,
    })
  },
}

module.exports = { webhookController }
