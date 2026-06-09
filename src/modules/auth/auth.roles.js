const adminRoles = new Set(['SUPER_ADMIN', 'OPERATIONS_ADMIN', 'FINANCE_ADMIN', 'RISK_ADMIN', 'READ_ONLY_ADMIN'])

function isAdminRole(role) {
  return adminRoles.has(role)
}

function isClientRole(role) {
  return typeof role === 'string' && role.startsWith('CLIENT_')
}

function canAccessPortal(role, portal) {
  if (portal === 'ADMIN') {
    return isAdminRole(role)
  }

  return isClientRole(role)
}

module.exports = {
  adminRoles,
  isAdminRole,
  isClientRole,
  canAccessPortal,
}
