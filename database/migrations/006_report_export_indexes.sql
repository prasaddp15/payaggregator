IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_PaymentTransaction_Client_Type_Date' AND object_id = OBJECT_ID('dbo.PaymentTransaction'))
BEGIN
    CREATE INDEX IX_PaymentTransaction_Client_Type_Date
    ON dbo.PaymentTransaction(ClientId, TransactionType, CreatedAt)
    INCLUDE (Status, Amount, Currency, GatewayId, ClientFeeAmount, GatewayFeeAmount, FixedFeeAmount, NetAmount, OurMarginAmount);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_PaymentTransaction_Gateway_Date' AND object_id = OBJECT_ID('dbo.PaymentTransaction'))
BEGIN
    CREATE INDEX IX_PaymentTransaction_Gateway_Date
    ON dbo.PaymentTransaction(GatewayId, CreatedAt)
    INCLUDE (TransactionType, Status, Amount, ClientFeeAmount, GatewayFeeAmount, FixedFeeAmount, OurMarginAmount);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_RefundTransaction_Client_Date' AND object_id = OBJECT_ID('dbo.RefundTransaction'))
BEGIN
    CREATE INDEX IX_RefundTransaction_Client_Date
    ON dbo.RefundTransaction(ClientId, CreatedAt)
    INCLUDE (Status, Amount, FeeAmount, GatewayId);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ChargebackTransaction_Client_Date' AND object_id = OBJECT_ID('dbo.ChargebackTransaction'))
BEGIN
    CREATE INDEX IX_ChargebackTransaction_Client_Date
    ON dbo.ChargebackTransaction(ClientId, CreatedAt)
    INCLUDE (Status, Amount, ChargebackFee);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ClientSettlementRequest_Client_Status_Date' AND object_id = OBJECT_ID('dbo.ClientSettlementRequest'))
BEGIN
    CREATE INDEX IX_ClientSettlementRequest_Client_Status_Date
    ON dbo.ClientSettlementRequest(ClientId, Status, RequestedAt)
    INCLUDE (RequestedAmount, Currency, SettlementCurrency, NetSettlementAmount, USDTAmount, FinalUSDTPayable);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ClientSettlementRequest_Status_Date' AND object_id = OBJECT_ID('dbo.ClientSettlementRequest'))
BEGIN
    CREATE INDEX IX_ClientSettlementRequest_Status_Date
    ON dbo.ClientSettlementRequest(Status, RequestedAt)
    INCLUDE (ClientId, RequestedAmount, Currency, SettlementCurrency, NetSettlementAmount, USDTAmount, FinalUSDTPayable);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_GatewayHealthLog_Gateway_CheckedAt' AND object_id = OBJECT_ID('dbo.GatewayHealthLog'))
BEGIN
    CREATE INDEX IX_GatewayHealthLog_Gateway_CheckedAt
    ON dbo.GatewayHealthLog(GatewayId, CheckedAt DESC)
    INCLUDE (TransactionType, SuccessRate, AverageResponseMs, IsHealthy);
END;
