const { Router } = require('express')
const { clientApiAuth } = require('../middleware/clientApiAuth.middleware')
const { clientRequestSignature } = require('../middleware/clientRequestSignature.middleware')
const { idempotency } = require('../middleware/idempotency.middleware')
const { ipWhitelist } = require('../middleware/ipWhitelist.middleware')
const { paymentController } = require('../modules/payment/payment.controller')
const { reportController } = require('../modules/report/report.controller')
const { settlementController } = require('../modules/settlement/settlement.controller')
const { webhookController } = require('../modules/webhook/webhook.controller')

const clientRoutes = Router()

clientRoutes.use(clientApiAuth)
clientRoutes.use(clientRequestSignature)
clientRoutes.use(ipWhitelist)

clientRoutes.post('/payment/payin/create', idempotency, paymentController.createPayin)
clientRoutes.get('/payment/payin/status/:transactionId', paymentController.getPayinStatus)
clientRoutes.post('/payment/payout/create', idempotency, paymentController.createPayout)
clientRoutes.get('/payment/payout/status/:transactionId', paymentController.getPayoutStatus)

clientRoutes.get('/settlement/balance', settlementController.getBalance)
clientRoutes.post('/settlement/request', settlementController.requestSettlement)
clientRoutes.get('/settlement/status/:settlementId', settlementController.getSettlementStatus)
clientRoutes.get('/settlement/history', settlementController.getSettlementHistory)
clientRoutes.get('/settlement/receipt/:settlementId', settlementController.getSettlementReceipt)

clientRoutes.get('/statement', reportController.clientStatement)
clientRoutes.get('/statement/download', reportController.downloadClientStatement)
clientRoutes.get('/reports/payin', reportController.clientPayin)
clientRoutes.get('/reports/payout', reportController.clientPayout)
clientRoutes.get('/reports/refund', reportController.clientRefund)
clientRoutes.get('/reports/chargeback', reportController.clientChargeback)
clientRoutes.get('/reports/settlement', reportController.clientSettlement)

clientRoutes.post('/webhook/status-update', webhookController.clientStatusUpdate)

module.exports = { clientRoutes }
