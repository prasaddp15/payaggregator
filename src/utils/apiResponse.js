function success(res, data, message = 'OK', statusCode = 200) {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
    meta: {
      requestId: res.req?.requestId || null,
      timestamp: new Date().toISOString(),
    },
  })
}

function fail(res, message, statusCode = 400, details = null) {
  return res.status(statusCode).json({
    success: false,
    message,
    details,
    meta: {
      requestId: res.req?.requestId || null,
      timestamp: new Date().toISOString(),
    },
  })
}

module.exports = {
  success,
  fail,
}
