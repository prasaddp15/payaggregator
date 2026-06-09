MERGE dbo.GatewayProvider AS target
USING (
    SELECT 'Stripe' AS Name, 'stripe' AS Code, 'https://api.stripe.com' AS BaseUrl, 1 AS Priority, 'INR,USDT' AS SupportedCurrencies
    UNION ALL SELECT 'Nuvei', 'nuvei', 'https://api.nuvei.com', 2, 'INR,USDT'
    UNION ALL SELECT 'PayDo', 'paydo', 'https://api.paydo.com', 3, 'INR,USDT'
    UNION ALL SELECT 'Checkout', 'checkout', 'https://api.checkout.com', 4, 'INR,USDT'
) AS source
ON target.Code = source.Code
WHEN MATCHED THEN
    UPDATE SET
        Name = source.Name,
        BaseUrl = source.BaseUrl,
        Priority = source.Priority,
        SupportedCurrencies = source.SupportedCurrencies,
        IsActive = 1,
        UpdatedAt = SYSUTCDATETIME()
WHEN NOT MATCHED THEN
    INSERT (
        Name,
        Code,
        BaseUrl,
        IsActive,
        Priority,
        DailyLimit,
        MonthlyLimit,
        MinAmount,
        MaxAmount,
        SupportedCurrencies,
        SupportsPayin,
        SupportsPayout,
        SupportsRefund,
        SupportsBalanceCheck
    )
    VALUES (
        source.Name,
        source.Code,
        source.BaseUrl,
        1,
        source.Priority,
        20000000,
        500000000,
        100,
        500000,
        source.SupportedCurrencies,
        1,
        1,
        1,
        0
    );

INSERT INTO dbo.GatewayFeeConfig (
    GatewayId,
    TransactionType,
    Currency,
    TrafficType,
    FeePercent,
    FixedFee,
    IsActive
)
SELECT
    gp.Id,
    fee.TransactionType,
    fee.Currency,
    fee.TrafficType,
    fee.FeePercent,
    fee.FixedFee,
    1
FROM dbo.GatewayProvider gp
CROSS APPLY (
    SELECT 'PAYIN' AS TransactionType, 'INR' AS Currency, 'NORMAL' AS TrafficType, CAST(2.0000 AS DECIMAL(9,4)) AS FeePercent, CAST(0 AS DECIMAL(18,2)) AS FixedFee
    UNION ALL SELECT 'PAYOUT', 'INR', 'NORMAL', 0.7500, 0
    UNION ALL SELECT 'SETTLEMENT', 'INR', NULL, 0.5000, 0
    UNION ALL SELECT 'REFUND', 'INR', NULL, 0.0000, 25
    UNION ALL SELECT 'CHARGEBACK', 'INR', NULL, 0.0000, 500
) fee
WHERE gp.Code IN ('stripe', 'nuvei', 'paydo', 'checkout')
AND NOT EXISTS (
    SELECT 1
    FROM dbo.GatewayFeeConfig existing
    WHERE existing.GatewayId = gp.Id
      AND existing.TransactionType = fee.TransactionType
      AND existing.Currency = fee.Currency
      AND ISNULL(existing.TrafficType, '') = ISNULL(fee.TrafficType, '')
);
