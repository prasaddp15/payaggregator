const bcrypt = require('bcryptjs')
const crypto = require('crypto')
const jwt = require('jsonwebtoken')
const { encryptText } = require('../../config/encryption')
const { env } = require('../../config/env')
const { sha256 } = require('../../utils/hash')
const { authRepository } = require('./auth.repository')
const { canAccessPortal } = require('./auth.roles')

function sanitizeUser(user) {
  return {
    id: user.Id || user.userId,
    clientId: user.ClientId || user.clientId || null,
    fullName: user.FullName || user.fullName,
    email: user.Email || user.email,
    role: user.Role || user.role,
    status: user.Status || user.status,
    companyName: user.CompanyName || user.companyName || null,
  }
}

function signToken(user) {
  return jwt.sign(
    {
      sub: String(user.id),
      clientId: user.clientId,
      role: user.role,
      email: user.email,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  )
}

function clientApprovalError(status) {
  const normalizedStatus = status || 'PendingReview'
  const message = normalizedStatus === 'Rejected'
    ? 'Account rejected. Please update your registered details with original business information, not demo or testing details.'
    : 'Account not activated. Please wait for admin approval or update your registered details with original business information, not demo or testing details.'
  const error = new Error(message)
  error.statusCode = 403
  return error
}

const authService = {
  async register(payload) {
    const existingUser = await authRepository.findUserByEmail(payload.email)

    if (existingUser) {
      const error = new Error('Email is already registered')
      error.statusCode = 409
      throw error
    }

    if (payload.accountType === 'ADMIN' && payload.adminRegistrationCode !== env.adminRegistrationCode) {
      const error = new Error('Invalid admin registration code')
      error.statusCode = 403
      throw error
    }

    const passwordHash = await bcrypt.hash(payload.password, 12)
    const apiSecret = crypto.randomBytes(32).toString('hex')
    const apiKey = `or_live_${crypto.randomBytes(16).toString('hex')}`

    const created =
      payload.accountType === 'ADMIN'
        ? await authRepository.createAdminUser({ ...payload, passwordHash })
        : await authRepository.createClientUser({
            ...payload,
            passwordHash,
            apiKey,
            apiSecretHash: sha256(apiSecret),
            apiSecretEncrypted: encryptText(apiSecret),
          })

    const user = {
      id: created.userId,
      clientId: created.clientId,
      fullName: payload.fullName,
      email: payload.email,
      role: payload.accountType === 'ADMIN' ? 'SUPER_ADMIN' : 'CLIENT_ADMIN',
      status: 'Active',
      companyName: payload.companyName || null,
    }

    return {
      user,
      token: payload.accountType === 'ADMIN' ? signToken(user) : null,
      apiCredential:
        payload.accountType === 'CLIENT'
          ? {
              apiKey,
              apiSecret,
              note: 'Store this API secret now. It will not be shown again.',
            }
          : null,
    }
  },

  async login(payload) {
    const userRecord = await authRepository.findUserByEmail(payload.email)

    if (!userRecord) {
      const error = new Error('Invalid email or password')
      error.statusCode = 401
      throw error
    }

    const isPasswordValid = await bcrypt.compare(payload.password, userRecord.PasswordHash)

    if (!isPasswordValid) {
      const error = new Error('Invalid email or password')
      error.statusCode = 401
      throw error
    }

    if (userRecord.Status !== 'Active') {
      const error = new Error('User account is not active')
      error.statusCode = 403
      throw error
    }

    const user = sanitizeUser(userRecord)

    if (!canAccessPortal(user.role, payload.portal)) {
      const error = new Error(payload.portal === 'ADMIN' ? 'This account does not have admin access' : 'This account does not have client access')
      error.statusCode = 403
      throw error
    }

    if (payload.portal === 'CLIENT' && userRecord.ClientStatus !== 'Active') {
      throw clientApprovalError(userRecord.ClientStatus)
    }

    await authRepository.markLogin(userRecord.Id)

    return {
      user,
      token: signToken(user),
    }
  },

  verifyToken(token) {
    return jwt.verify(token, env.jwtSecret)
  },
}

module.exports = { authService }
