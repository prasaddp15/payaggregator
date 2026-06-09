const logger = {
  child(defaultMeta = {}) {
    return {
      info: (message, meta = {}) => logger.info(message, { ...defaultMeta, ...meta }),
      warn: (message, meta = {}) => logger.warn(message, { ...defaultMeta, ...meta }),
      error: (message, meta = {}) => logger.error(message, { ...defaultMeta, ...meta }),
    }
  },

  info(message, meta = {}) {
    console.log(JSON.stringify({ level: 'info', message, timestamp: new Date().toISOString(), ...meta }))
  },
  warn(message, meta = {}) {
    console.warn(JSON.stringify({ level: 'warn', message, timestamp: new Date().toISOString(), ...meta }))
  },
  error(message, meta = {}) {
    console.error(JSON.stringify({ level: 'error', message, timestamp: new Date().toISOString(), ...meta }))
  },
}

module.exports = { logger }
