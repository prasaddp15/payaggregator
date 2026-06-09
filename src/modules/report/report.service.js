const { sql, getPool } = require('../../config/database')

const DEFAULT_LIMIT = 100
const MAX_LIMIT = 1000

function parseLimit(value) {
  const parsed = Number(value || DEFAULT_LIMIT)
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_LIMIT
  return Math.min(Math.trunc(parsed), MAX_LIMIT)
}

function addDateRange(request, query, columnName) {
  const filters = []

  if (query.from) {
    request.input('FromDate', sql.DateTime2, new Date(query.from))
    filters.push(`${columnName} >= @FromDate`)
  }

  if (query.to) {
    request.input('ToDate', sql.DateTime2, new Date(query.to))
    filters.push(`${columnName} <= @ToDate`)
  }

  return filters.length ? ` AND ${filters.join(' AND ')}` : ''
}

async function runQuery(configure) {
  const pool = await getPool()
  const request = pool.request()
  const statement = configure(request)
  const result = await request.query(statement)
  return result.recordset
}

function withLimit(request, query) {
  request.input('Limit', sql.Int, parseLimit(query.limit))
}

const reportService = {
  async clientStatement(clientId, query = {}) {
    return runQuery((request) => {
      withLimit(request, query)
      request.input('ClientId', sql.BigInt, clientId)
      const dateFilter = addDateRange(request, query, 'cl.CreatedAt')

      return `
        SELECT TOP (@Limit)
          cl.Id,
          cl.ReferenceType,
          cl.ReferenceId,
          cl.EntryType,
          cl.Direction,
          cl.Currency,
          cl.GrossAmount,
          cl.FeeAmount,
          cl.NetAmount,
          cl.BalanceBefore,
          cl.BalanceAfter,
          cl.GatewayTransactionId,
          cl.Remarks,
          cl.CreatedAt,
          gp.Name AS GatewayName,
          gp.Code AS GatewayCode
        FROM dbo.ClientLedger cl
        LEFT JOIN dbo.GatewayProvider gp ON gp.Id = cl.GatewayId
        WHERE cl.ClientId = @ClientId
          ${dateFilter}
        ORDER BY cl.CreatedAt DESC, cl.Id DESC;
      `
    })
  },

  async clientTransactions(clientId, transactionType, query = {}) {
    return runQuery((request) => {
      withLimit(request, query)
      request.input('ClientId', sql.BigInt, clientId)
      request.input('TransactionType', sql.NVarChar(30), transactionType)
      const dateFilter = addDateRange(request, query, 'pt.CreatedAt')

      return `
        SELECT TOP (@Limit)
          pt.Id,
          pt.ClientOrderId,
          pt.InternalTransactionId,
          pt.GatewayTransactionId,
          pt.PlayerId,
          pt.TransactionType,
          pt.TrafficType,
          pt.Amount,
          pt.Currency,
          pt.Status,
          pt.ClientFeeAmount,
          pt.GatewayFeeAmount,
          pt.FixedFeeAmount,
          pt.NetAmount,
          pt.OurMarginAmount,
          pt.CreatedAt,
          pt.UpdatedAt,
          gp.Name AS GatewayName,
          gp.Code AS GatewayCode
        FROM dbo.PaymentTransaction pt
        LEFT JOIN dbo.GatewayProvider gp ON gp.Id = pt.GatewayId
        WHERE pt.ClientId = @ClientId
          AND pt.TransactionType = @TransactionType
          ${dateFilter}
        ORDER BY pt.CreatedAt DESC, pt.Id DESC;
      `
    })
  },

  async clientRefunds(clientId, query = {}) {
    return runQuery((request) => {
      withLimit(request, query)
      request.input('ClientId', sql.BigInt, clientId)
      const dateFilter = addDateRange(request, query, 'rt.CreatedAt')

      return `
        SELECT TOP (@Limit)
          rt.Id,
          rt.RefundReferenceId,
          rt.GatewayRefundId,
          rt.Amount,
          rt.FeeAmount,
          rt.Status,
          rt.Reason,
          rt.CreatedAt,
          pt.InternalTransactionId,
          gp.Name AS GatewayName,
          gp.Code AS GatewayCode
        FROM dbo.RefundTransaction rt
        INNER JOIN dbo.PaymentTransaction pt ON pt.Id = rt.OriginalTransactionId
        LEFT JOIN dbo.GatewayProvider gp ON gp.Id = rt.GatewayId
        WHERE rt.ClientId = @ClientId
          ${dateFilter}
        ORDER BY rt.CreatedAt DESC, rt.Id DESC;
      `
    })
  },

  async clientChargebacks(clientId, query = {}) {
    return runQuery((request) => {
      withLimit(request, query)
      request.input('ClientId', sql.BigInt, clientId)
      const dateFilter = addDateRange(request, query, 'cb.CreatedAt')

      return `
        SELECT TOP (@Limit)
          cb.Id,
          cb.PlayerId,
          cb.Amount,
          cb.ChargebackFee,
          cb.Reason,
          cb.Status,
          cb.Source,
          cb.CreatedAt,
          pt.InternalTransactionId
        FROM dbo.ChargebackTransaction cb
        INNER JOIN dbo.PaymentTransaction pt ON pt.Id = cb.OriginalTransactionId
        WHERE cb.ClientId = @ClientId
          ${dateFilter}
        ORDER BY cb.CreatedAt DESC, cb.Id DESC;
      `
    })
  },

  async clientSettlements(clientId, query = {}) {
    return runQuery((request) => {
      withLimit(request, query)
      request.input('ClientId', sql.BigInt, clientId)
      const dateFilter = addDateRange(request, query, 'csr.RequestedAt')

      return `
        SELECT TOP (@Limit)
          csr.Id,
          csr.RequestedAmount,
          csr.Currency,
          csr.SettlementCurrency,
          csr.USDTNetwork,
          csr.USDTWalletAddress,
          csr.ConversionRate,
          csr.GrossSettlementAmount,
          csr.FeeAmount,
          csr.NetSettlementAmount,
          csr.USDTAmount,
          csr.NetworkFee,
          csr.FinalUSDTPayable,
          csr.Status,
          csr.PaymentProofUrl,
          csr.TxHash,
          csr.RequestedAt,
          csr.ApprovedAt,
          csr.PaidAt
        FROM dbo.ClientSettlementRequest csr
        WHERE csr.ClientId = @ClientId
          ${dateFilter}
        ORDER BY csr.RequestedAt DESC, csr.Id DESC;
      `
    })
  },

  async adminLedger(query = {}) {
    return runQuery((request) => {
      withLimit(request, query)
      const dateFilter = addDateRange(request, query, 'cl.CreatedAt')

      return `
        SELECT TOP (@Limit)
          cl.Id,
          c.CompanyName,
          cl.ClientId,
          cl.ReferenceType,
          cl.ReferenceId,
          cl.EntryType,
          cl.Direction,
          cl.Currency,
          cl.GrossAmount,
          cl.FeeAmount,
          cl.NetAmount,
          cl.BalanceBefore,
          cl.BalanceAfter,
          cl.GatewayTransactionId,
          cl.Remarks,
          cl.CreatedAt,
          gp.Name AS GatewayName,
          gp.Code AS GatewayCode
        FROM dbo.ClientLedger cl
        INNER JOIN dbo.Clients c ON c.Id = cl.ClientId
        LEFT JOIN dbo.GatewayProvider gp ON gp.Id = cl.GatewayId
        WHERE 1 = 1
          ${dateFilter}
        ORDER BY cl.CreatedAt DESC, cl.Id DESC;
      `
    })
  },

  async gatewayPerformance(query = {}) {
    return runQuery((request) => {
      const dateFilter = addDateRange(request, query, 'pt.CreatedAt')

      return `
        SELECT
          gp.Id AS GatewayId,
          gp.Name AS GatewayName,
          gp.Code AS GatewayCode,
          COUNT(pt.Id) AS TransactionCount,
          SUM(CASE WHEN pt.Status = 'Success' THEN 1 ELSE 0 END) AS SuccessCount,
          SUM(CASE WHEN pt.Status = 'Failed' THEN 1 ELSE 0 END) AS FailureCount,
          CAST(
            CASE WHEN COUNT(pt.Id) = 0 THEN 0
                 ELSE (SUM(CASE WHEN pt.Status = 'Success' THEN 1 ELSE 0 END) * 100.0 / COUNT(pt.Id))
            END AS DECIMAL(9,4)
          ) AS SuccessRate,
          COALESCE(SUM(pt.Amount), 0) AS Volume,
          MAX(gh.CheckedAt) AS LastHealthCheckedAt,
          MAX(CAST(gh.IsHealthy AS INT)) AS IsHealthy
        FROM dbo.GatewayProvider gp
        LEFT JOIN dbo.PaymentTransaction pt ON pt.GatewayId = gp.Id
          ${dateFilter}
        OUTER APPLY (
          SELECT TOP 1 h.CheckedAt, h.IsHealthy
          FROM dbo.GatewayHealthLog h
          WHERE h.GatewayId = gp.Id
          ORDER BY h.CheckedAt DESC, h.Id DESC
        ) gh
        GROUP BY gp.Id, gp.Name, gp.Code
        ORDER BY Volume DESC, gp.Name ASC;
      `
    })
  },

  async clientProfitLoss(query = {}) {
    return runQuery((request) => {
      const dateFilter = addDateRange(request, query, 'pt.CreatedAt')

      return `
        SELECT
          c.Id AS ClientId,
          c.CompanyName,
          COUNT(pt.Id) AS TransactionCount,
          COALESCE(SUM(CASE WHEN pt.TransactionType = 'PAYIN' THEN pt.Amount ELSE 0 END), 0) AS PayinVolume,
          COALESCE(SUM(CASE WHEN pt.TransactionType = 'PAYOUT' THEN pt.Amount ELSE 0 END), 0) AS PayoutVolume,
          COALESCE(SUM(pt.ClientFeeAmount + pt.FixedFeeAmount), 0) AS ClientFees,
          COALESCE(SUM(pt.GatewayFeeAmount), 0) AS GatewayFees,
          COALESCE(SUM(pt.OurMarginAmount), 0) AS CompanyMargin
        FROM dbo.Clients c
        LEFT JOIN dbo.PaymentTransaction pt ON pt.ClientId = c.Id
          ${dateFilter}
        GROUP BY c.Id, c.CompanyName
        ORDER BY CompanyMargin DESC, PayinVolume DESC;
      `
    })
  },

  async gatewayProfitLoss(query = {}) {
    return runQuery((request) => {
      const dateFilter = addDateRange(request, query, 'pt.CreatedAt')

      return `
        SELECT
          gp.Id AS GatewayId,
          gp.Name AS GatewayName,
          gp.Code AS GatewayCode,
          COUNT(pt.Id) AS TransactionCount,
          COALESCE(SUM(pt.Amount), 0) AS Volume,
          COALESCE(SUM(pt.GatewayFeeAmount), 0) AS GatewayFees,
          COALESCE(SUM(pt.ClientFeeAmount + pt.FixedFeeAmount), 0) AS ClientFees,
          COALESCE(SUM(pt.OurMarginAmount), 0) AS CompanyMargin
        FROM dbo.GatewayProvider gp
        LEFT JOIN dbo.PaymentTransaction pt ON pt.GatewayId = gp.Id
          ${dateFilter}
        GROUP BY gp.Id, gp.Name, gp.Code
        ORDER BY CompanyMargin DESC, Volume DESC;
      `
    })
  },

  async settlementPayable(query = {}) {
    return runQuery((request) => {
      withLimit(request, query)
      const dateFilter = addDateRange(request, query, 'csr.RequestedAt')

      return `
        SELECT TOP (@Limit)
          csr.Id,
          csr.ClientId,
          c.CompanyName,
          csr.RequestedAmount,
          csr.Currency,
          csr.SettlementCurrency,
          csr.NetSettlementAmount,
          csr.USDTAmount,
          csr.FinalUSDTPayable,
          csr.Status,
          csr.RequestedAt,
          csr.ApprovedAt,
          csr.PaidAt
        FROM dbo.ClientSettlementRequest csr
        INNER JOIN dbo.Clients c ON c.Id = csr.ClientId
        WHERE csr.Status IN ('Requested', 'Pending', 'Approved', 'Processing')
          ${dateFilter}
        ORDER BY csr.RequestedAt DESC, csr.Id DESC;
      `
    })
  },
}

module.exports = { reportService }
