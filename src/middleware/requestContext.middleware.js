const crypto = require('crypto')
const { logger } = require('../utils/logger')

function requestContext(req, res, next) {
  req.requestId = req.header('x-request-id') || crypto.randomUUID()
  req.logger = logger.child({
    requestId: req.requestId,
    method: req.method,
    path: req.originalUrl,
  })
  res.setHeader('x-request-id', req.requestId)
  next()
}

module.exports = { requestContext }
