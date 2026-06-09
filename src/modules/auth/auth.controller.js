const { asyncHandler } = require('../../utils/asyncHandler')
const { success } = require('../../utils/apiResponse')
const { authService } = require('./auth.service')
const { loginSchema, registerSchema } = require('./auth.validation')

const authController = {
  register: asyncHandler(async (req, res) => {
    const payload = registerSchema.parse(req.body)
    const result = await authService.register(payload)
    return success(res, result, 'Registration completed', 201)
  }),

  login: asyncHandler(async (req, res) => {
    const payload = loginSchema.parse(req.body)
    const result = await authService.login(payload)
    return success(res, result, 'Login successful')
  }),

  me: asyncHandler(async (req, res) => {
    return success(res, { user: req.authUser })
  }),
}

module.exports = { authController }
