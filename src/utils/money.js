function toMoney(value) {
  return Number(Number(value || 0).toFixed(2))
}

function percentOf(amount, percent) {
  return toMoney((Number(amount || 0) * Number(percent || 0)) / 100)
}

module.exports = {
  toMoney,
  percentOf,
}
