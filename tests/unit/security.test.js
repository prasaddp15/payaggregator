const assert = require('node:assert/strict')
const test = require('node:test')
const { loadWithMocks } = require('../helpers/moduleMock')

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code
      return this
    },
    json(payload) {
      this.body = payload
      return this
    },
  }
}

test('client API auth rejects requests without API key', async () => {
  const { clientApiAuth } = require('../../src/middleware/clientApiAuth.middleware')
  const req = { header: () => null }
  const res = createResponse()
  let nextCalled = false

  await clientApiAuth(req, res, () => {
    nextCalled = true
  })

  assert.equal(nextCalled, false)
  assert.equal(res.statusCode, 401)
  assert.equal(res.body.success, false)
  assert.match(res.body.message, /API key/i)
})

test('client portal auth rejects non-client roles', async () => {
  const { clientPortalAuth } = require('../../src/middleware/clientPortalAuth.middleware')
  const req = { authUser: { id: '1', role: 'SUPER_ADMIN', clientId: null, email: 'admin@example.com' } }
  const res = createResponse()
  let nextCalled = false

  await clientPortalAuth(req, res, () => {
    nextCalled = true
  })

  assert.equal(nextCalled, false)
  assert.equal(res.statusCode, 403)
  assert.match(res.body.message, /Client role/i)
})

test('client portal auth exposes client auth context for approved client roles', async () => {
  const { module, restore } = loadWithMocks('src/middleware/clientPortalAuth.middleware.js', {
    'src/config/database.js': {
      sql: {
        BigInt: 'BigInt',
      },
      getPool: async () => ({
        request() {
          return {
            input() {
              return this
            },
            async query() {
              return { recordset: [{ Status: 'Active' }] }
            },
          }
        },
      }),
    },
  })

  try {
    const req = { authUser: { id: '7', role: 'CLIENT_ADMIN', clientId: 3, email: 'client@example.com' } }
    const res = createResponse()
    let nextCalled = false

    await module.clientPortalAuth(req, res, () => {
      nextCalled = true
    })

    assert.equal(nextCalled, true)
    assert.deepEqual(req.clientAuth, {
      userId: 7,
      clientId: 3,
      email: 'client@example.com',
      role: 'CLIENT_ADMIN',
      clientStatus: 'Active',
    })
  } finally {
    restore()
  }
})

test('client portal auth rejects pending client accounts', async () => {
  const { module, restore } = loadWithMocks('src/middleware/clientPortalAuth.middleware.js', {
    'src/config/database.js': {
      sql: {
        BigInt: 'BigInt',
      },
      getPool: async () => ({
        request() {
          return {
            input() {
              return this
            },
            async query() {
              return { recordset: [{ Status: 'PendingReview' }] }
            },
          }
        },
      }),
    },
  })

  try {
    const req = { authUser: { id: '7', role: 'CLIENT_ADMIN', clientId: 3, email: 'client@example.com' } }
    const res = createResponse()
    let nextCalled = false

    await module.clientPortalAuth(req, res, () => {
      nextCalled = true
    })

    assert.equal(nextCalled, false)
    assert.equal(res.statusCode, 403)
    assert.match(res.body.message, /not activated/i)
  } finally {
    restore()
  }
})

test('IP whitelist rejects clients with no configured IPs when mandatory', async () => {
  const { module, restore } = loadWithMocks('src/middleware/ipWhitelist.middleware.js', {
    'src/config/env.js': {
      env: {
        requireClientIpWhitelist: true,
      },
    },
    'src/config/database.js': {
      sql: {
        BigInt: 'BigInt',
      },
      getPool: async () => ({
        request() {
          return {
            input() {
              return this
            },
            async query() {
              return { recordset: [] }
            },
          }
        },
      }),
    },
  })

  try {
    const req = {
      clientAuth: { clientId: 1 },
      ip: '127.0.0.1',
      socket: {},
    }
    const res = createResponse()
    let nextCalled = false

    await module.ipWhitelist(req, res, () => {
      nextCalled = true
    })

    assert.equal(nextCalled, false)
    assert.equal(res.statusCode, 403)
    assert.match(res.body.message, /whitelist/i)
  } finally {
    restore()
  }
})

test('IP whitelist allows exact matching active client IP', async () => {
  const { module, restore } = loadWithMocks('src/middleware/ipWhitelist.middleware.js', {
    'src/config/env.js': {
      env: {
        requireClientIpWhitelist: true,
      },
    },
    'src/config/database.js': {
      sql: {
        BigInt: 'BigInt',
      },
      getPool: async () => ({
        request() {
          return {
            input() {
              return this
            },
            async query() {
              return { recordset: [{ IpAddress: '127.0.0.1' }] }
            },
          }
        },
      }),
    },
  })

  try {
    const req = {
      clientAuth: { clientId: 1 },
      ip: '::ffff:127.0.0.1',
      socket: {},
    }
    const res = createResponse()
    let nextCalled = false

    await module.ipWhitelist(req, res, () => {
      nextCalled = true
    })

    assert.equal(nextCalled, true)
    assert.equal(res.body, null)
  } finally {
    restore()
  }
})
