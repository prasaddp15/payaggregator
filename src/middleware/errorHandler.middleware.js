const { fail } = require('../utils/apiResponse')
const { errorLogService } = require('../modules/errorLog/errorLog.service')
const { logger } = require('../utils/logger')

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err)
  }

  logger.error(err.message || 'Unhandled error', {
    requestId: req.requestId,
    stack: process.env.NODE_ENV === 'production' ? undefined : err.stack,
  })

  const statusCode = err.name === 'ZodError' ? 400 : err.statusCode || 500

  errorLogService
    .record(err, req, statusCode)
    .catch((logError) => logger.error('Failed to write error log', { requestId: req.requestId, error: logError.message }))

  if (err.name === 'ZodError') {
    return fail(res, 'Validation failed', 400, err.issues)
  }

  return fail(res, err.message || 'Internal server error', statusCode)
}

module.exports = { errorHandler }
