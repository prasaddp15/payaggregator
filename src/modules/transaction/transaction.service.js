const { sql, getPool } = require('../../config/database')

const DEFAULT_LIMIT = 100
const MAX_LIMIT = 1000

function parseLimit(value) {
  const parsed = Number(value || DEFAULT_LIMIT)
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_LIMIT
  return Math.min(Math.trunc(parsed), MAX_LIMIT)
}

function addDateRange(request, query) {
  const filters = []

  if (query.from) {
    request.input('FromDate', sql.DateTime2, new Date(query.from))
    filters.push('pt.CreatedAt >= @FromDate')
  }

  if (query.to) {
    request.input('ToDate', sql.DateTime2, new Date(query.to))
    filters.push('pt.CreatedAt <= @ToDate')
  }

  return filters
}

function httpError(message, statusCode = 400) {
  const error = new Error(message)
  error.statusCode = statusCode
  return error
}

const transactionService = {
  async list(query = {}, transactionType = null) {
    const pool = await getPool()
    const request = pool.request()
    const filters = addDateRange(request, query)

    request.input('Limit', sql.Int, parseLimit(query.limit))

    if (transactionType) {
      request.input('TransactionType', sql.NVarChar(30), transactionType)
      filters.push('pt.TransactionType = @TransactionType')
    }

    if (query.status) {
      request.input('Status', sql.NVarChar(40), query.status)
      filters.push('pt.Status = @Status')
    }

    if (query.clientId) {
      request.input('ClientId', sql.BigInt, query.clientId)
      filters.push('pt.ClientId = @ClientId')
    }

    if (query.gatewayId) {
      request.input('GatewayId', sql.BigInt, query.gatewayId)
      filters.push('pt.GatewayId = @GatewayId')
    }

    const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : ''
    const result = await request.query(`
      SELECT TOP (@Limit)
        pt.Id,
        pt.ClientId,
        c.CompanyName,
        pt.GatewayId,
        gp.Name AS GatewayName,
        gp.Code AS GatewayCode,
        pt.ClientOrderId,
        pt.InternalTransactionId,
        pt.GatewayTransactionId,
        pt.PlayerId,
        pt.TransactionType,
        pt.TrafficType,
        pt.Amount,
        pt.Currency,
        pt.Status,
        pt.GatewayFeeAmount,
        pt.ClientFeeAmount,
        pt.FixedFeeAmount,
        pt.NetAmount,
        pt.OurMarginAmount,
        pt.FailureReason,
        pt.CreatedAt,
        pt.UpdatedAt
      FROM dbo.PaymentTransaction pt
      INNER JOIN dbo.Clients c ON c.Id = pt.ClientId
      LEFT JOIN dbo.GatewayProvider gp ON gp.Id = pt.GatewayId
      ${whereClause}
      ORDER BY pt.CreatedAt DESC, pt.Id DESC;
    `)

    return result.recordset
  },

  async getById(id) {
    const pool = await getPool()
    const result = await pool
      .request()
      .input('Id', sql.BigInt, id)
      .query(`
        SELECT TOP 1
          pt.*,
          c.CompanyName,
          gp.Name AS GatewayName,
          gp.Code AS GatewayCode
        FROM dbo.PaymentTransaction pt
        INNER JOIN dbo.Clients c ON c.Id = pt.ClientId
        LEFT JOIN dbo.GatewayProvider gp ON gp.Id = pt.GatewayId
        WHERE pt.Id = @Id;
      `)

    const transaction = result.recordset[0]
    if (!transaction) throw httpError('Transaction not found', 404)
    return transaction
  },

  async statusCheck(id) {
    const transaction = await this.getById(id)
    return {
      id: transaction.Id,
      internalTransactionId: transaction.InternalTransactionId,
      gatewayTransactionId: transaction.GatewayTransactionId,
      status: transaction.Status,
      checked: true,
      checkedAt: new Date().toISOString(),
    }
  },
}

module.exports = { transactionService }
