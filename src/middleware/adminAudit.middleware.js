const { auditLogService } = require('../modules/audit/auditLog.service')

function adminAudit(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next()
  }

  res.on('finish', () => {
    auditLogService
      .record({
        adminUserId: Number(req.admin?.id || 0),
        action: `${req.method} ${req.route?.path || req.originalUrl}`,
        entityType: req.baseUrl || 'admin',
        entityId: req.params?.id || null,
        newValue: {
          body: req.body,
          statusCode: res.statusCode,
          requestId: req.requestId,
        },
        ipAddress: req.ip,
      })
      .catch((error) => req.logger?.error('Failed to write admin audit log', { error: error.message }))
  })

  return next()
}

module.exports = { adminAudit }
