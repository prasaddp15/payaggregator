const { Router } = require('express')
const { authToken } = require('../middleware/authToken.middleware')
const { clientPortalAuth } = require('../middleware/clientPortalAuth.middleware')
const { clientPortalController } = require('../modules/clientPortal/clientPortal.controller')
const { reportController } = require('../modules/report/report.controller')
const { settlementController } = require('../modules/settlement/settlement.controller')

const clientPortalRoutes = Router()

clientPortalRoutes.use(authToken)
clientPortalRoutes.use(clientPortalAuth)

clientPortalRoutes.get('/settlement/balance', settlementController.getBalance)
clientPortalRoutes.post('/settlement/request', settlementController.requestSettlement)
clientPortalRoutes.get('/settlement/history', settlementController.getSettlementHistory)
clientPortalRoutes.get('/settlement/status/:settlementId', settlementController.getSettlementStatus)
clientPortalRoutes.get('/settlement/receipt/:settlementId', settlementController.getSettlementReceipt)

clientPortalRoutes.get('/statement', reportController.clientStatement)
clientPortalRoutes.get('/statement/download', reportController.downloadClientStatement)
clientPortalRoutes.get('/reports/payin', reportController.clientPayin)
clientPortalRoutes.get('/reports/payout', reportController.clientPayout)
clientPortalRoutes.get('/reports/refund', reportController.clientRefund)
clientPortalRoutes.get('/reports/chargeback', reportController.clientChargeback)
clientPortalRoutes.get('/reports/settlement', reportController.clientSettlement)
clientPortalRoutes.get('/api-credentials', clientPortalController.apiCredentials)
clientPortalRoutes.post('/api-credentials/:id/rotate-secret', clientPortalController.rotateApiSecret)
clientPortalRoutes.get('/profile', clientPortalController.profile)
clientPortalRoutes.get('/webhook-settings', clientPortalController.webhookSettings)
clientPortalRoutes.put('/webhook-settings', clientPortalController.updateWebhookSettings)
clientPortalRoutes.get('/risk-profiles', clientPortalController.riskProfiles)

module.exports = { clientPortalRoutes }
