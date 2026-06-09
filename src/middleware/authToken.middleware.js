const { authService } = require('../modules/auth/auth.service')
const { fail } = require('../utils/apiResponse')

function authToken(req, res, next) {
  const header = req.header('authorization') || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null

  if (!token) {
    return fail(res, 'Authorization token is required', 401)
  }

  try {
    const decoded = authService.verifyToken(token)
    req.authUser = {
      id: decoded.sub,
      clientId: decoded.clientId || null,
      role: decoded.role,
      email: decoded.email,
    }
    return next()
  } catch {
    return fail(res, 'Invalid or expired token', 401)
  }
}

module.exports = { authToken }
