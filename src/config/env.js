require('dotenv').config()

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  frontendOrigin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
  clientApiKeyHeader: process.env.CLIENT_API_KEY_HEADER || 'x-api-key',
  clientSignatureHeader: process.env.CLIENT_SIGNATURE_HEADER || 'x-api-signature',
  clientTimestampHeader: process.env.CLIENT_TIMESTAMP_HEADER || 'x-api-timestamp',
  requireClientSignature: process.env.CLIENT_REQUIRE_SIGNATURE === 'true',
  clientSignatureToleranceSeconds: Number(process.env.CLIENT_SIGNATURE_TOLERANCE_SECONDS || 300),
  requireClientIpWhitelist: process.env.CLIENT_REQUIRE_IP_WHITELIST === 'true',
  webhookSignatureHeader: process.env.WEBHOOK_SIGNATURE_HEADER || 'x-webhook-signature',
  webhookTimestampHeader: process.env.WEBHOOK_TIMESTAMP_HEADER || 'x-webhook-timestamp',
  webhookSignatureToleranceSeconds: Number(process.env.WEBHOOK_SIGNATURE_TOLERANCE_SECONDS || 300),
  jwtSecret: process.env.JWT_SECRET || 'dev_only_replace_this_secret',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  adminRegistrationCode: process.env.ADMIN_REGISTRATION_CODE || '',
  mssql: {
    server: process.env.MSSQL_SERVER || 'localhost',
    port: Number(process.env.MSSQL_PORT || 1433),
    database: process.env.MSSQL_DATABASE || 'OneRoute',
    user: process.env.MSSQL_USER || '',
    password: process.env.MSSQL_PASSWORD || '',
    options: {
      encrypt: process.env.MSSQL_ENCRYPT === 'true',
      trustServerCertificate: process.env.MSSQL_TRUST_SERVER_CERTIFICATE !== 'false',
    },
  },
}

module.exports = { env }
