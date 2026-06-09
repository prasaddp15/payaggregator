# OneRoute Backend

Node.js and MSSQL backend structure for the OneRoute payment gateway aggregator.

## Run Locally

```bash
cp .env.example .env
npm install
npm run dev
```

Health check:

```http
GET /api/health
```

## Main Modules

- Gateway management and gateway adapters
- Payment aggregator service
- Gateway routing service
- Fee calculation service
- Ledger service
- Settlement service
- Refund and chargeback modules
- Risk profile module
- Webhook processing
- Admin and client reports
# payaggregator
