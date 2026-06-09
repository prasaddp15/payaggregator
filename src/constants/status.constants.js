const PAYMENT_TRANSACTION_STATUS = Object.freeze({
  CREATED: 'Created',
  PENDING: 'Pending',
  PROCESSING: 'Processing',
  SUCCESS: 'Success',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
  REFUNDED: 'Refunded',
  CHARGEBACK: 'Chargeback',
})

const REFUND_STATUS = Object.freeze({
  REQUESTED: 'Requested',
  PENDING: 'Pending',
  PROCESSING: 'Processing',
  SUCCESS: 'Success',
  FAILED: 'Failed',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
})

const CHARGEBACK_STATUS = Object.freeze({
  CREATED: 'Created',
  PENDING: 'Pending',
  ACCEPTED: 'Accepted',
  DISPUTED: 'Disputed',
  WON: 'Won',
  LOST: 'Lost',
  CLOSED: 'Closed',
})

const SETTLEMENT_STATUS = Object.freeze({
  REQUESTED: 'Requested',
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  PROCESSING: 'Processing',
  PAID: 'Paid',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
})

const LEDGER_DIRECTION = Object.freeze({
  CREDIT: 'Credit',
  DEBIT: 'Debit',
})

const WEBHOOK_PROCESSED_STATUS = Object.freeze({
  ACCEPTED: 'Accepted',
  FAILED: 'Failed',
  DUPLICATE: 'Duplicate',
})

const IDEMPOTENCY_STATUS = Object.freeze({
  PROCESSING: 'Processing',
  COMPLETED: 'Completed',
  FAILED: 'Failed',
})

const CALLBACK_STATUS = Object.freeze({
  PENDING: 'Pending',
  SUCCESS: 'Success',
  FAILED: 'Failed',
})

const USDT_CONVERSION_STATUS = Object.freeze({
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  COMPLETED: 'Completed',
})

const RISK_LEVEL = Object.freeze({
  NO_RISK: 'NoRisk',
  LOW_RISK: 'LowRisk',
  MEDIUM_RISK: 'MediumRisk',
  HIGH_RISK: 'HighRisk',
  REPEAT_CHARGEBACK: 'RepeatChargeback',
})

function valuesOf(statusObject) {
  return Object.values(statusObject)
}

function isValidStatus(statusObject, value) {
  return valuesOf(statusObject).includes(value)
}

module.exports = {
  PAYMENT_TRANSACTION_STATUS,
  REFUND_STATUS,
  CHARGEBACK_STATUS,
  SETTLEMENT_STATUS,
  LEDGER_DIRECTION,
  WEBHOOK_PROCESSED_STATUS,
  IDEMPOTENCY_STATUS,
  CALLBACK_STATUS,
  USDT_CONVERSION_STATUS,
  RISK_LEVEL,
  valuesOf,
  isValidStatus,
}
