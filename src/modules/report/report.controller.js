const { reportService } = require('./report.service')
const { success, fail } = require('../../utils/apiResponse')
const { asyncHandler } = require('../../utils/asyncHandler')

function escapeCsvValue(value) {
  if (value === null || value === undefined) return ''
  const text = value instanceof Date ? value.toISOString() : String(value)
  if (!/[",\n\r]/.test(text)) return text
  return `"${text.replace(/"/g, '""')}"`
}

function toCsv(rows) {
  if (!rows.length) return ''

  const columns = Object.keys(rows[0])
  const header = columns.map(escapeCsvValue).join(',')
  const body = rows.map((row) => columns.map((column) => escapeCsvValue(row[column])).join(','))

  return [header, ...body].join('\n')
}

function sendTabularDownload(res, rows, filename, format) {
  const normalizedFormat = String(format || 'csv').toLowerCase()

  if (normalizedFormat === 'pdf') {
    return fail(res, 'PDF export is not enabled for this report yet', 400)
  }

  const content = toCsv(rows)
  const isExcel = normalizedFormat === 'xlsx' || normalizedFormat === 'excel'
  const extension = isExcel ? 'xls' : 'csv'
  const contentType = isExcel ? 'application/vnd.ms-excel' : 'text/csv'

  res.setHeader('Content-Type', `${contentType}; charset=utf-8`)
  res.setHeader('Content-Disposition', `attachment; filename="${filename}.${extension}"`)
  return res.status(200).send(content)
}

const reportController = {
  clientStatement: asyncHandler(async (req, res) => {
    return success(res, await reportService.clientStatement(req.clientAuth.clientId, req.query))
  }),

  downloadClientStatement: asyncHandler(async (req, res) => {
    const rows = await reportService.clientStatement(req.clientAuth.clientId, req.query)
    return sendTabularDownload(res, rows, `client-${req.clientAuth.clientId}-statement`, req.query.format)
  }),

  clientPayin: asyncHandler(async (req, res) => {
    return success(res, await reportService.clientTransactions(req.clientAuth.clientId, 'PAYIN', req.query))
  }),

  clientPayout: asyncHandler(async (req, res) => {
    return success(res, await reportService.clientTransactions(req.clientAuth.clientId, 'PAYOUT', req.query))
  }),

  clientRefund: asyncHandler(async (req, res) => {
    return success(res, await reportService.clientRefunds(req.clientAuth.clientId, req.query))
  }),

  clientChargeback: asyncHandler(async (req, res) => {
    return success(res, await reportService.clientChargebacks(req.clientAuth.clientId, req.query))
  }),

  clientSettlement: asyncHandler(async (req, res) => {
    return success(res, await reportService.clientSettlements(req.clientAuth.clientId, req.query))
  }),

  adminLedger: asyncHandler(async (req, res) => {
    return success(res, await reportService.adminLedger(req.query))
  }),

  downloadAdminLedger: asyncHandler(async (req, res) => {
    const rows = await reportService.adminLedger(req.query)
    return sendTabularDownload(res, rows, 'admin-ledger', req.query.format)
  }),

  gatewayPerformance: asyncHandler(async (req, res) => {
    return success(res, await reportService.gatewayPerformance(req.query))
  }),

  clientProfitLoss: asyncHandler(async (req, res) => {
    return success(res, await reportService.clientProfitLoss(req.query))
  }),

  gatewayProfitLoss: asyncHandler(async (req, res) => {
    return success(res, await reportService.gatewayProfitLoss(req.query))
  }),

  settlementPayable: asyncHandler(async (req, res) => {
    return success(res, await reportService.settlementPayable(req.query))
  }),
}

module.exports = { reportController }
