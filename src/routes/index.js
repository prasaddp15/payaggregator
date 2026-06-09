const { Router } = require('express')
const { adminRoutes } = require('./admin.routes')
const { authRoutes } = require('./auth.routes')
const { clientPortalRoutes } = require('./clientPortal.routes')
const { clientRoutes } = require('./client.routes')
const { healthRoutes } = require('./health.routes')
const { webhookRoutes } = require('./webhook.routes')

const routes = Router()

routes.use('/health', healthRoutes)
routes.use('/auth', authRoutes)
routes.use('/portal/client', clientPortalRoutes)
routes.use('/client', clientRoutes)
routes.use('/admin', adminRoutes)
routes.use('/payment/webhook', webhookRoutes)

module.exports = { routes }
