const { fail } = require('../utils/apiResponse')

const rolePermissions = {
  SUPER_ADMIN: ['*'],
  OPERATIONS_ADMIN: [
    'client:read',
    'client:manage',
    'gateway:read',
    'gateway:manage',
    'config:read',
    'config:manage',
    'routing:read',
    'routing:manage',
    'transaction:read',
    'transaction:manage',
    'callback:read',
    'callback:manage',
    'settlement:read',
    'report:read',
  ],
  FINANCE_ADMIN: [
    'client:read',
    'config:read',
    'config:manage',
    'fee:read',
    'fee:manage',
    'transaction:read',
    'settlement:read',
    'settlement:manage',
    'refund:read',
    'refund:manage',
    'usdt:read',
    'usdt:manage',
    'ledger:read',
    'callback:read',
    'callback:manage',
    'report:read',
  ],
  RISK_ADMIN: [
    'transaction:read',
    'refund:read',
    'chargeback:read',
    'chargeback:manage',
    'risk:read',
    'risk:manage',
    'report:read',
  ],
  READ_ONLY_ADMIN: ['read:*'],
}

function hasPermission(role, permission) {
  const permissions = rolePermissions[role] || []
  const [scope] = permission.split(':')
  return permissions.includes('*') || permissions.includes(permission) || permissions.includes('read:*') && permission.endsWith(':read') || permissions.includes(`${scope}:*`)
}

function requireAdminPermission(permission) {
  return (req, res, next) => {
    if (!req.admin?.role) {
      return fail(res, 'Admin authentication is required', 401)
    }

    if (!hasPermission(req.admin.role, permission)) {
      return fail(res, 'Admin role does not have permission for this operation', 403, {
        requiredPermission: permission,
        role: req.admin.role,
      })
    }

    return next()
  }
}

module.exports = { requireAdminPermission, rolePermissions, hasPermission }
