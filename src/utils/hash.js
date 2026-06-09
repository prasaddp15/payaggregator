const crypto = require('crypto')

function sha256(value) {
  if (!value) return null
  return crypto.createHash('sha256').update(String(value).trim().toLowerCase()).digest('hex')
}

function sha256Raw(value) {
  if (value === undefined || value === null) return null
  return crypto.createHash('sha256').update(String(value)).digest('hex')
}

function hmacSha256Hex(secret, value) {
  return crypto.createHmac('sha256', String(secret || '')).update(String(value || '')).digest('hex')
}

function timingSafeEqualHex(left, right) {
  if (!left || !right) return false
  const leftBuffer = Buffer.from(String(left), 'hex')
  const rightBuffer = Buffer.from(String(right), 'hex')
  if (leftBuffer.length !== rightBuffer.length) return false
  return crypto.timingSafeEqual(leftBuffer, rightBuffer)
}

module.exports = { sha256, sha256Raw, hmacSha256Hex, timingSafeEqualHex }
