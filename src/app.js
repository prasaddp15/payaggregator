const cors = require('cors')
const express = require('express')
const helmet = require('helmet')
const morgan = require('morgan')
const { errorHandler } = require('./middleware/errorHandler.middleware')
const { notFoundHandler } = require('./middleware/notFound.middleware')
const { requestContext } = require('./middleware/requestContext.middleware')
const { routes } = require('./routes')

function createApp() {
  const app = express()

  app.use(helmet())
  app.use(cors({ origin: process.env.FRONTEND_ORIGIN || true, credentials: true }))
  app.use(express.json({
    limit: '2mb',
    verify: (req, res, buf) => {
      req.rawBody = buf.toString('utf8')
    },
  }))
  app.use(express.urlencoded({ extended: true }))
  app.use(requestContext)
  app.use(morgan('dev'))

  app.use('/api', routes)

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}

module.exports = { createApp }
