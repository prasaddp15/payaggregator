const { authService } = require('../modules/auth/auth.service')
const { isAdminRole } = require('../modules/auth/auth.roles')
const { fail } = require('../utils/apiResponse')

function adminAuth(req, res, next) {
  const header = req.header('authorization') || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null

  if (!token) {
    return fail(res, 'Admin authorization token is required', 401)
  }

  try {
    const decoded = authService.verifyToken(token)

    if (!isAdminRole(decoded.role)) {
      return fail(res, 'Admin role is required', 403)
    }

    req.admin = {
      id: decoded.sub,
      role: decoded.role,
      email: decoded.email,
    }

    return next()
  } catch {
    return fail(res, 'Invalid or expired admin token', 401)
  }
}

module.exports = { adminAuth }
