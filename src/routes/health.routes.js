const { Router } = require('express')
const { healthController } = require('../modules/health/health.controller')

const healthRoutes = Router()

healthRoutes.get('/', healthController.status)
healthRoutes.get('/db', healthController.database)

module.exports = { healthRoutes }
