const { env } = require('../config/env')
const { decryptText } = require('../config/encryption')
const { fail } = require('../utils/apiResponse')
const { hmacSha256Hex, timingSafeEqualHex } = require('../utils/hash')

function buildClientSignaturePayload(req, timestamp) {
  return [
    timestamp,
    req.method.toUpperCase(),
    req.originalUrl,
    req.rawBody || JSON.stringify(req.body || {}),
  ].join('.')
}

function clientRequestSignature(req, res, next) {
  const signature = req.header(env.clientSignatureHeader)
  const timestamp = req.header(env.clientTimestampHeader)

  if (!env.requireClientSignature && !signature && !timestamp) {
    return next()
  }

  if (!signature || !timestamp) {
    return fail(res, 'Client request signature and timestamp are required', 401)
  }

  const timestampSeconds = Number(timestamp)
  if (!Number.isFinite(timestampSeconds)) {
    return fail(res, 'Client signature timestamp is invalid', 401)
  }

  const nowSeconds = Math.floor(Date.now() / 1000)
  if (Math.abs(nowSeconds - timestampSeconds) > env.clientSignatureToleranceSeconds) {
    return fail(res, 'Client signature timestamp is outside allowed tolerance', 401)
  }

  const encryptedSecret = req.clientCredential?.apiSecretEncrypted
  const secretHash = req.clientCredential?.apiSecretHash
  const secret = encryptedSecret ? decryptText(encryptedSecret) : secretHash

  if (!secret) {
    return fail(res, 'Client API secret is not available for signature validation', 401)
  }

  const expectedSignature = hmacSha256Hex(secret, buildClientSignaturePayload(req, timestamp))

  if (!timingSafeEqualHex(expectedSignature, signature)) {
    return fail(res, 'Client request signature is invalid', 401)
  }

  return next()
}

module.exports = { clientRequestSignature, buildClientSignaturePayload }
