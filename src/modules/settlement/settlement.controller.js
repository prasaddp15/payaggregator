const { asyncHandler } = require('../../utils/asyncHandler')
const { SETTLEMENT_STATUS } = require('../../constants/status.constants')
const { success } = require('../../utils/apiResponse')
const { settlementService } = require('./settlement.service')

const settlementController = {
  getBalance: asyncHandler(async (req, res) => success(res, await settlementService.getBalance(req.clientAuth.clientId))),
  requestSettlement: asyncHandler(async (req, res) => success(res, await settlementService.request(req.body, req.clientAuth), 'Settlement requested', 201)),
  getSettlementStatus: asyncHandler(async (req, res) => success(res, await settlementService.getStatus(req.params.settlementId, req.clientAuth.clientId))),
  getSettlementHistory: asyncHandler(async (req, res) => success(res, await settlementService.history(req.clientAuth.clientId))),
  getSettlementReceipt: asyncHandler(async (req, res) => success(res, await settlementService.receipt(req.params.settlementId, req.clientAuth.clientId))),
  adminList: asyncHandler(async (req, res) => success(res, await settlementService.adminList())),
  adminGetById: asyncHandler(async (req, res) => success(res, await settlementService.getStatus(req.params.id))),
  approve: asyncHandler(async (req, res) => success(res, await settlementService.transition(req.params.id, SETTLEMENT_STATUS.APPROVED, req.admin?.id, req.body), 'Settlement approved')),
  reject: asyncHandler(async (req, res) => success(res, await settlementService.transition(req.params.id, SETTLEMENT_STATUS.REJECTED, req.admin?.id, req.body), 'Settlement rejected')),
  processing: asyncHandler(async (req, res) => success(res, await settlementService.transition(req.params.id, SETTLEMENT_STATUS.PROCESSING, req.admin?.id, req.body), 'Settlement processing')),
  markPaid: asyncHandler(async (req, res) => success(res, await settlementService.transition(req.params.id, SETTLEMENT_STATUS.PAID, req.admin?.id, req.body), 'Settlement marked paid')),
  uploadProof: asyncHandler(async (req, res) => success(res, await settlementService.proof(req.params.id, req.body), 'Settlement proof saved')),
}

module.exports = { settlementController }
