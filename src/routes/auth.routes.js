const { Router } = require('express')
const { authToken } = require('../middleware/authToken.middleware')
const { authController } = require('../modules/auth/auth.controller')

const authRoutes = Router()

authRoutes.post('/register', authController.register)
authRoutes.post('/login', authController.login)
authRoutes.get('/me', authToken, authController.me)

module.exports = { authRoutes }
