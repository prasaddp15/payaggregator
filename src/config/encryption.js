const crypto = require('crypto')

const algorithm = 'aes-256-gcm'

function getKey() {
  const configuredKey = process.env.ENCRYPTION_KEY || ''
  return crypto.createHash('sha256').update(configuredKey).digest()
}

function encryptText(value) {
  if (!value) return null
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv(algorithm, getKey(), iv)
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`
}

function decryptText(payload) {
  if (!payload) return null
  const [ivHex, tagHex, encryptedHex] = payload.split(':')
  if (!ivHex || !tagHex || !encryptedHex) {
    throw new Error('Invalid encrypted payload format')
  }
  const decipher = crypto.createDecipheriv(algorithm, getKey(), Buffer.from(ivHex, 'hex'))
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'))
  const decrypted = Buffer.concat([decipher.update(Buffer.from(encryptedHex, 'hex')), decipher.final()])
  return decrypted.toString('utf8')
}

module.exports = {
  encryptText,
  decryptText,
}
