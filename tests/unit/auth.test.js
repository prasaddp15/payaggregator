const assert = require('node:assert/strict')
const test = require('node:test')
const bcrypt = require('bcryptjs')
const { loadWithMocks } = require('../helpers/moduleMock')

const password = 'Password@123'
const passwordHash = bcrypt.hashSync(password, 4)

function loadAuthServiceWithUser(userRecord) {
  let markLoginCount = 0

  const { module, restore } = loadWithMocks('src/modules/auth/auth.service.js', {
    'src/config/env.js': {
      env: {
        jwtSecret: 'test_secret',
        jwtExpiresIn: '1h',
        adminRegistrationCode: 'admin-code',
      },
    },
    'src/modules/auth/auth.repository.js': {
      authRepository: {
        async findUserByEmail() {
          return userRecord
        },
        async markLogin() {
          markLoginCount += 1
        },
      },
    },
  })

  return {
    authService: module.authService,
    restore,
    getMarkLoginCount: () => markLoginCount,
  }
}

test('admin portal login rejects client roles before issuing a login', async () => {
  const { authService, restore, getMarkLoginCount } = loadAuthServiceWithUser({
    Id: 1,
    ClientId: 10,
    FullName: 'Client User',
    Email: 'client@example.com',
    PasswordHash: passwordHash,
    Role: 'CLIENT_ADMIN',
    Status: 'Active',
    CompanyName: 'Client Co',
  })

  try {
    await assert.rejects(
      () => authService.login({ email: 'client@example.com', password, portal: 'ADMIN' }),
      (error) => {
        assert.equal(error.statusCode, 403)
        assert.match(error.message, /admin access/i)
        return true
      }
    )
    assert.equal(getMarkLoginCount(), 0)
  } finally {
    restore()
  }
})

test('client portal login rejects admin roles before issuing a login', async () => {
  const { authService, restore, getMarkLoginCount } = loadAuthServiceWithUser({
    Id: 2,
    ClientId: null,
    FullName: 'Admin User',
    Email: 'admin@example.com',
    PasswordHash: passwordHash,
    Role: 'SUPER_ADMIN',
    Status: 'Active',
    CompanyName: null,
  })

  try {
    await assert.rejects(
      () => authService.login({ email: 'admin@example.com', password, portal: 'CLIENT' }),
      (error) => {
        assert.equal(error.statusCode, 403)
        assert.match(error.message, /client access/i)
        return true
      }
    )
    assert.equal(getMarkLoginCount(), 0)
  } finally {
    restore()
  }
})

test('CLIENT_ADMIN is a client role, not an admin portal role', () => {
  const { isAdminRole, isClientRole } = require('../../src/modules/auth/auth.roles')

  assert.equal(isAdminRole('CLIENT_ADMIN'), false)
  assert.equal(isClientRole('CLIENT_ADMIN'), true)
  assert.equal(isAdminRole('SUPER_ADMIN'), true)
  assert.equal(isClientRole('SUPER_ADMIN'), false)
})

test('client portal login rejects pending client approval before issuing a login', async () => {
  const { authService, restore, getMarkLoginCount } = loadAuthServiceWithUser({
    Id: 3,
    ClientId: 30,
    FullName: 'Pending Client',
    Email: 'pending@example.com',
    PasswordHash: passwordHash,
    Role: 'CLIENT_ADMIN',
    Status: 'Active',
    ClientStatus: 'PendingReview',
    CompanyName: 'Pending Co',
  })

  try {
    await assert.rejects(
      () => authService.login({ email: 'pending@example.com', password, portal: 'CLIENT' }),
      (error) => {
        assert.equal(error.statusCode, 403)
        assert.match(error.message, /not activated/i)
        return true
      }
    )
    assert.equal(getMarkLoginCount(), 0)
  } finally {
    restore()
  }
})

test('client portal login rejects rejected client accounts before issuing a login', async () => {
  const { authService, restore, getMarkLoginCount } = loadAuthServiceWithUser({
    Id: 4,
    ClientId: 40,
    FullName: 'Rejected Client',
    Email: 'rejected@example.com',
    PasswordHash: passwordHash,
    Role: 'CLIENT_ADMIN',
    Status: 'Active',
    ClientStatus: 'Rejected',
    CompanyName: 'Rejected Co',
  })

  try {
    await assert.rejects(
      () => authService.login({ email: 'rejected@example.com', password, portal: 'CLIENT' }),
      (error) => {
        assert.equal(error.statusCode, 403)
        assert.match(error.message, /rejected/i)
        return true
      }
    )
    assert.equal(getMarkLoginCount(), 0)
  } finally {
    restore()
  }
})
