IF OBJECT_ID('dbo.GatewayProvider', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.GatewayProvider (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        Name NVARCHAR(150) NOT NULL,
        Code NVARCHAR(50) NOT NULL,
        BaseUrl NVARCHAR(500) NULL,
        IsActive BIT NOT NULL CONSTRAINT DF_GatewayProvider_IsActive DEFAULT 1,
        Priority INT NOT NULL CONSTRAINT DF_GatewayProvider_Priority DEFAULT 100,
        DailyLimit DECIMAL(18,2) NULL,
        MonthlyLimit DECIMAL(18,2) NULL,
        MinAmount DECIMAL(18,2) NULL,
        MaxAmount DECIMAL(18,2) NULL,
        SupportedCurrencies NVARCHAR(500) NOT NULL CONSTRAINT DF_GatewayProvider_SupportedCurrencies DEFAULT 'INR',
        SupportsPayin BIT NOT NULL CONSTRAINT DF_GatewayProvider_SupportsPayin DEFAULT 1,
        SupportsPayout BIT NOT NULL CONSTRAINT DF_GatewayProvider_SupportsPayout DEFAULT 1,
        SupportsRefund BIT NOT NULL CONSTRAINT DF_GatewayProvider_SupportsRefund DEFAULT 0,
        SupportsBalanceCheck BIT NOT NULL CONSTRAINT DF_GatewayProvider_SupportsBalanceCheck DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_GatewayProvider_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NULL
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_GatewayProvider_Code' AND object_id = OBJECT_ID('dbo.GatewayProvider'))
BEGIN
    CREATE UNIQUE INDEX UX_GatewayProvider_Code ON dbo.GatewayProvider(Code);
END;

IF OBJECT_ID('dbo.GatewayCredential', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.GatewayCredential (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        GatewayId BIGINT NOT NULL,
        MerchantId NVARCHAR(200) NULL,
        ApiKeyEncrypted NVARCHAR(MAX) NULL,
        SecretKeyEncrypted NVARCHAR(MAX) NULL,
        WebhookSecretEncrypted NVARCHAR(MAX) NULL,
        Environment NVARCHAR(30) NOT NULL CONSTRAINT DF_GatewayCredential_Environment DEFAULT 'Sandbox',
        IsActive BIT NOT NULL CONSTRAINT DF_GatewayCredential_IsActive DEFAULT 1,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_GatewayCredential_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NULL,
        CONSTRAINT FK_GatewayCredential_GatewayProvider FOREIGN KEY (GatewayId) REFERENCES dbo.GatewayProvider(Id)
    );
END;

IF OBJECT_ID('dbo.ClientIpWhitelist', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ClientIpWhitelist (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        ClientId BIGINT NOT NULL,
        IpAddress NVARCHAR(100) NOT NULL,
        IsActive BIT NOT NULL CONSTRAINT DF_ClientIpWhitelist_IsActive DEFAULT 1,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_ClientIpWhitelist_CreatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_ClientIpWhitelist_Clients FOREIGN KEY (ClientId) REFERENCES dbo.Clients(Id)
    );
END;

IF OBJECT_ID('dbo.ClientGatewayConfig', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ClientGatewayConfig (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        ClientId BIGINT NOT NULL,
        GatewayId BIGINT NOT NULL,
        IsPayinEnabled BIT NOT NULL CONSTRAINT DF_ClientGatewayConfig_IsPayinEnabled DEFAULT 1,
        IsPayoutEnabled BIT NOT NULL CONSTRAINT DF_ClientGatewayConfig_IsPayoutEnabled DEFAULT 1,
        IsSettlementEnabled BIT NOT NULL CONSTRAINT DF_ClientGatewayConfig_IsSettlementEnabled DEFAULT 1,
        PayinFeePercent DECIMAL(9,4) NOT NULL CONSTRAINT DF_ClientGatewayConfig_PayinFeePercent DEFAULT 0,
        PayoutFeePercent DECIMAL(9,4) NOT NULL CONSTRAINT DF_ClientGatewayConfig_PayoutFeePercent DEFAULT 0,
        SettlementFeePercent DECIMAL(9,4) NOT NULL CONSTRAINT DF_ClientGatewayConfig_SettlementFeePercent DEFAULT 0,
        RefundFee DECIMAL(18,2) NOT NULL CONSTRAINT DF_ClientGatewayConfig_RefundFee DEFAULT 0,
        ChargebackFee DECIMAL(18,2) NOT NULL CONSTRAINT DF_ClientGatewayConfig_ChargebackFee DEFAULT 0,
        UsdtSettlementFeePercent DECIMAL(9,4) NOT NULL CONSTRAINT DF_ClientGatewayConfig_UsdtSettlementFeePercent DEFAULT 0,
        IsActive BIT NOT NULL CONSTRAINT DF_ClientGatewayConfig_IsActive DEFAULT 1,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_ClientGatewayConfig_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NULL,
        CONSTRAINT FK_ClientGatewayConfig_Clients FOREIGN KEY (ClientId) REFERENCES dbo.Clients(Id),
        CONSTRAINT FK_ClientGatewayConfig_GatewayProvider FOREIGN KEY (GatewayId) REFERENCES dbo.GatewayProvider(Id)
    );
END;

IF OBJECT_ID('dbo.GatewayFeeConfig', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.GatewayFeeConfig (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        GatewayId BIGINT NOT NULL,
        TransactionType NVARCHAR(30) NOT NULL,
        Currency NVARCHAR(20) NOT NULL,
        TrafficType NVARCHAR(30) NULL,
        FeePercent DECIMAL(9,4) NOT NULL CONSTRAINT DF_GatewayFeeConfig_FeePercent DEFAULT 0,
        FixedFee DECIMAL(18,2) NOT NULL CONSTRAINT DF_GatewayFeeConfig_FixedFee DEFAULT 0,
        IsActive BIT NOT NULL CONSTRAINT DF_GatewayFeeConfig_IsActive DEFAULT 1,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_GatewayFeeConfig_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NULL,
        CONSTRAINT FK_GatewayFeeConfig_GatewayProvider FOREIGN KEY (GatewayId) REFERENCES dbo.GatewayProvider(Id)
    );
END;

IF OBJECT_ID('dbo.GatewayRoutingRule', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.GatewayRoutingRule (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        ClientId BIGINT NOT NULL,
        GatewayId BIGINT NOT NULL,
        TransactionType NVARCHAR(30) NOT NULL,
        Currency NVARCHAR(20) NOT NULL,
        TrafficType NVARCHAR(30) NOT NULL,
        MinAmount DECIMAL(18,2) NULL,
        MaxAmount DECIMAL(18,2) NULL,
        Priority INT NOT NULL CONSTRAINT DF_GatewayRoutingRule_Priority DEFAULT 100,
        IsFallbackAllowed BIT NOT NULL CONSTRAINT DF_GatewayRoutingRule_IsFallbackAllowed DEFAULT 1,
        IsActive BIT NOT NULL CONSTRAINT DF_GatewayRoutingRule_IsActive DEFAULT 1,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_GatewayRoutingRule_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NULL,
        CONSTRAINT FK_GatewayRoutingRule_Clients FOREIGN KEY (ClientId) REFERENCES dbo.Clients(Id),
        CONSTRAINT FK_GatewayRoutingRule_GatewayProvider FOREIGN KEY (GatewayId) REFERENCES dbo.GatewayProvider(Id)
    );
END;

IF OBJECT_ID('dbo.PaymentTransaction', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.PaymentTransaction (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        ClientId BIGINT NOT NULL,
        GatewayId BIGINT NULL,
        ClientOrderId NVARCHAR(150) NOT NULL,
        IdempotencyKey NVARCHAR(200) NULL,
        InternalTransactionId NVARCHAR(150) NOT NULL,
        GatewayTransactionId NVARCHAR(200) NULL,
        PlayerId NVARCHAR(150) NOT NULL,
        TransactionType NVARCHAR(30) NOT NULL,
        TrafficType NVARCHAR(30) NOT NULL,
        Amount DECIMAL(18,2) NOT NULL,
        Currency NVARCHAR(20) NOT NULL,
        Status NVARCHAR(40) NOT NULL,
        GatewayFeePercent DECIMAL(9,4) NOT NULL CONSTRAINT DF_PaymentTransaction_GatewayFeePercent DEFAULT 0,
        GatewayFeeAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_PaymentTransaction_GatewayFeeAmount DEFAULT 0,
        ClientFeePercent DECIMAL(9,4) NOT NULL CONSTRAINT DF_PaymentTransaction_ClientFeePercent DEFAULT 0,
        ClientFeeAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_PaymentTransaction_ClientFeeAmount DEFAULT 0,
        FixedFeeAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_PaymentTransaction_FixedFeeAmount DEFAULT 0,
        TaxAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_PaymentTransaction_TaxAmount DEFAULT 0,
        NetAmount DECIMAL(18,2) NOT NULL,
        OurMarginAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_PaymentTransaction_OurMarginAmount DEFAULT 0,
        CallbackUrl NVARCHAR(1000) NULL,
        RedirectUrl NVARCHAR(1000) NULL,
        GatewayResponseJson NVARCHAR(MAX) NULL,
        FailureReason NVARCHAR(1000) NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_PaymentTransaction_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NULL,
        CONSTRAINT FK_PaymentTransaction_Clients FOREIGN KEY (ClientId) REFERENCES dbo.Clients(Id),
        CONSTRAINT FK_PaymentTransaction_GatewayProvider FOREIGN KEY (GatewayId) REFERENCES dbo.GatewayProvider(Id)
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_PaymentTransaction_ClientOrderType' AND object_id = OBJECT_ID('dbo.PaymentTransaction'))
BEGIN
    CREATE UNIQUE INDEX UX_PaymentTransaction_ClientOrderType ON dbo.PaymentTransaction(ClientId, ClientOrderId, TransactionType);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_PaymentTransaction_InternalTransactionId' AND object_id = OBJECT_ID('dbo.PaymentTransaction'))
BEGIN
    CREATE UNIQUE INDEX UX_PaymentTransaction_InternalTransactionId ON dbo.PaymentTransaction(InternalTransactionId);
END;

IF OBJECT_ID('dbo.PaymentWebhookLog', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.PaymentWebhookLog (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        GatewayId BIGINT NULL,
        TransactionId BIGINT NULL,
        GatewayTransactionId NVARCHAR(200) NULL,
        RawPayload NVARCHAR(MAX) NOT NULL,
        Signature NVARCHAR(500) NULL,
        IsValid BIT NOT NULL CONSTRAINT DF_PaymentWebhookLog_IsValid DEFAULT 0,
        ProcessedStatus NVARCHAR(50) NOT NULL,
        ErrorMessage NVARCHAR(1000) NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_PaymentWebhookLog_CreatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_PaymentWebhookLog_GatewayProvider FOREIGN KEY (GatewayId) REFERENCES dbo.GatewayProvider(Id),
        CONSTRAINT FK_PaymentWebhookLog_PaymentTransaction FOREIGN KEY (TransactionId) REFERENCES dbo.PaymentTransaction(Id)
    );
END;

IF OBJECT_ID('dbo.RefundTransaction', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.RefundTransaction (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        OriginalTransactionId BIGINT NOT NULL,
        ClientId BIGINT NOT NULL,
        GatewayId BIGINT NULL,
        RefundReferenceId NVARCHAR(150) NOT NULL,
        GatewayRefundId NVARCHAR(200) NULL,
        Amount DECIMAL(18,2) NOT NULL,
        FeeAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_RefundTransaction_FeeAmount DEFAULT 0,
        Status NVARCHAR(40) NOT NULL,
        Reason NVARCHAR(1000) NULL,
        CreatedBy BIGINT NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_RefundTransaction_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NULL,
        CONSTRAINT FK_RefundTransaction_PaymentTransaction FOREIGN KEY (OriginalTransactionId) REFERENCES dbo.PaymentTransaction(Id),
        CONSTRAINT FK_RefundTransaction_Clients FOREIGN KEY (ClientId) REFERENCES dbo.Clients(Id),
        CONSTRAINT FK_RefundTransaction_GatewayProvider FOREIGN KEY (GatewayId) REFERENCES dbo.GatewayProvider(Id)
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_RefundTransaction_RefundReferenceId' AND object_id = OBJECT_ID('dbo.RefundTransaction'))
BEGIN
    CREATE UNIQUE INDEX UX_RefundTransaction_RefundReferenceId ON dbo.RefundTransaction(RefundReferenceId);
END;

IF OBJECT_ID('dbo.ChargebackTransaction', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ChargebackTransaction (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        OriginalTransactionId BIGINT NOT NULL,
        ClientId BIGINT NOT NULL,
        PlayerId NVARCHAR(150) NOT NULL,
        Amount DECIMAL(18,2) NOT NULL,
        ChargebackFee DECIMAL(18,2) NOT NULL CONSTRAINT DF_ChargebackTransaction_ChargebackFee DEFAULT 0,
        Reason NVARCHAR(1000) NULL,
        Status NVARCHAR(40) NOT NULL,
        Source NVARCHAR(40) NOT NULL,
        CreatedBy BIGINT NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_ChargebackTransaction_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NULL,
        CONSTRAINT FK_ChargebackTransaction_PaymentTransaction FOREIGN KEY (OriginalTransactionId) REFERENCES dbo.PaymentTransaction(Id),
        CONSTRAINT FK_ChargebackTransaction_Clients FOREIGN KEY (ClientId) REFERENCES dbo.Clients(Id)
    );
END;

IF OBJECT_ID('dbo.PlayerRiskProfile', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.PlayerRiskProfile (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        ClientId BIGINT NOT NULL,
        PlayerId NVARCHAR(150) NOT NULL,
        EmailHash NVARCHAR(500) NULL,
        PhoneHash NVARCHAR(500) NULL,
        DeviceHash NVARCHAR(500) NULL,
        IpAddress NVARCHAR(100) NULL,
        BankOrUpiHash NVARCHAR(500) NULL,
        CryptoAddressHash NVARCHAR(500) NULL,
        ChargebackCount INT NOT NULL CONSTRAINT DF_PlayerRiskProfile_ChargebackCount DEFAULT 0,
        RefundCount INT NOT NULL CONSTRAINT DF_PlayerRiskProfile_RefundCount DEFAULT 0,
        SuccessfulDepositCount INT NOT NULL CONSTRAINT DF_PlayerRiskProfile_SuccessfulDepositCount DEFAULT 0,
        FailedTransactionCount INT NOT NULL CONSTRAINT DF_PlayerRiskProfile_FailedTransactionCount DEFAULT 0,
        RiskLevel NVARCHAR(40) NOT NULL CONSTRAINT DF_PlayerRiskProfile_RiskLevel DEFAULT 'NoRisk',
        IsBlocked BIT NOT NULL CONSTRAINT DF_PlayerRiskProfile_IsBlocked DEFAULT 0,
        LastUpdatedAt DATETIME2 NOT NULL CONSTRAINT DF_PlayerRiskProfile_LastUpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_PlayerRiskProfile_Clients FOREIGN KEY (ClientId) REFERENCES dbo.Clients(Id)
    );
END;

IF OBJECT_ID('dbo.ClientSettlementRequest', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ClientSettlementRequest (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        ClientId BIGINT NOT NULL,
        RequestedAmount DECIMAL(18,2) NOT NULL,
        Currency NVARCHAR(20) NOT NULL,
        SettlementCurrency NVARCHAR(20) NOT NULL,
        USDTNetwork NVARCHAR(30) NULL,
        USDTWalletAddress NVARCHAR(300) NULL,
        ConversionRate DECIMAL(18,6) NULL,
        GrossSettlementAmount DECIMAL(18,2) NOT NULL,
        FeeAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_ClientSettlementRequest_FeeAmount DEFAULT 0,
        NetSettlementAmount DECIMAL(18,2) NOT NULL,
        USDTAmount DECIMAL(18,8) NULL,
        NetworkFee DECIMAL(18,8) NULL,
        FinalUSDTPayable DECIMAL(18,8) NULL,
        Status NVARCHAR(40) NOT NULL,
        AdminRemarks NVARCHAR(1000) NULL,
        PaymentProofUrl NVARCHAR(1000) NULL,
        TxHash NVARCHAR(300) NULL,
        RequestedAt DATETIME2 NOT NULL CONSTRAINT DF_ClientSettlementRequest_RequestedAt DEFAULT SYSUTCDATETIME(),
        ApprovedAt DATETIME2 NULL,
        PaidAt DATETIME2 NULL,
        CreatedBy BIGINT NULL,
        ApprovedBy BIGINT NULL,
        CONSTRAINT FK_ClientSettlementRequest_Clients FOREIGN KEY (ClientId) REFERENCES dbo.Clients(Id)
    );
END;

IF OBJECT_ID('dbo.ClientLedger', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ClientLedger (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        ClientId BIGINT NOT NULL,
        ReferenceType NVARCHAR(50) NOT NULL,
        ReferenceId BIGINT NOT NULL,
        EntryType NVARCHAR(60) NOT NULL,
        Direction NVARCHAR(20) NOT NULL,
        Currency NVARCHAR(20) NOT NULL,
        GrossAmount DECIMAL(18,2) NOT NULL,
        FeeAmount DECIMAL(18,2) NOT NULL CONSTRAINT DF_ClientLedger_FeeAmount DEFAULT 0,
        NetAmount DECIMAL(18,2) NOT NULL,
        BalanceBefore DECIMAL(18,2) NOT NULL,
        BalanceAfter DECIMAL(18,2) NOT NULL,
        GatewayId BIGINT NULL,
        GatewayTransactionId NVARCHAR(200) NULL,
        Remarks NVARCHAR(1000) NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_ClientLedger_CreatedAt DEFAULT SYSUTCDATETIME(),
        CreatedBy BIGINT NULL,
        CONSTRAINT FK_ClientLedger_Clients FOREIGN KEY (ClientId) REFERENCES dbo.Clients(Id),
        CONSTRAINT FK_ClientLedger_GatewayProvider FOREIGN KEY (GatewayId) REFERENCES dbo.GatewayProvider(Id)
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ClientLedger_Client_Date' AND object_id = OBJECT_ID('dbo.ClientLedger'))
BEGIN
    CREATE INDEX IX_ClientLedger_Client_Date ON dbo.ClientLedger(ClientId, CreatedAt);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ClientLedger_Reference' AND object_id = OBJECT_ID('dbo.ClientLedger'))
BEGIN
    CREATE INDEX IX_ClientLedger_Reference ON dbo.ClientLedger(ReferenceType, ReferenceId);
END;

IF OBJECT_ID('dbo.UsdtInrConversion', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.UsdtInrConversion (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        ClientId BIGINT NULL,
        USDTAmount DECIMAL(18,8) NOT NULL,
        INRRate DECIMAL(18,6) NOT NULL,
        GrossINR DECIMAL(18,2) NOT NULL,
        ConversionFee DECIMAL(18,2) NOT NULL CONSTRAINT DF_UsdtInrConversion_ConversionFee DEFAULT 0,
        NetINR DECIMAL(18,2) NOT NULL,
        Status NVARCHAR(40) NOT NULL,
        TxHash NVARCHAR(300) NULL,
        Remarks NVARCHAR(1000) NULL,
        CreatedBy BIGINT NOT NULL,
        ApprovedBy BIGINT NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_UsdtInrConversion_CreatedAt DEFAULT SYSUTCDATETIME(),
        ApprovedAt DATETIME2 NULL,
        CONSTRAINT FK_UsdtInrConversion_Clients FOREIGN KEY (ClientId) REFERENCES dbo.Clients(Id)
    );
END;

IF OBJECT_ID('dbo.IdempotencyKey', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.IdempotencyKey (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        ClientId BIGINT NOT NULL,
        IdempotencyKey NVARCHAR(200) NOT NULL,
        ClientOrderId NVARCHAR(150) NULL,
        RequestHash NVARCHAR(500) NOT NULL,
        ResponseJson NVARCHAR(MAX) NULL,
        Status NVARCHAR(40) NOT NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_IdempotencyKey_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NULL,
        CONSTRAINT FK_IdempotencyKey_Clients FOREIGN KEY (ClientId) REFERENCES dbo.Clients(Id)
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_IdempotencyKey_Client_Key' AND object_id = OBJECT_ID('dbo.IdempotencyKey'))
BEGIN
    CREATE UNIQUE INDEX UX_IdempotencyKey_Client_Key ON dbo.IdempotencyKey(ClientId, IdempotencyKey);
END;

IF OBJECT_ID('dbo.GatewayHealthLog', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.GatewayHealthLog (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        GatewayId BIGINT NOT NULL,
        TransactionType NVARCHAR(30) NOT NULL,
        SuccessCount INT NOT NULL CONSTRAINT DF_GatewayHealthLog_SuccessCount DEFAULT 0,
        FailureCount INT NOT NULL CONSTRAINT DF_GatewayHealthLog_FailureCount DEFAULT 0,
        SuccessRate DECIMAL(9,4) NOT NULL CONSTRAINT DF_GatewayHealthLog_SuccessRate DEFAULT 0,
        AverageResponseMs INT NULL,
        IsHealthy BIT NOT NULL CONSTRAINT DF_GatewayHealthLog_IsHealthy DEFAULT 1,
        CheckedAt DATETIME2 NOT NULL CONSTRAINT DF_GatewayHealthLog_CheckedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_GatewayHealthLog_GatewayProvider FOREIGN KEY (GatewayId) REFERENCES dbo.GatewayProvider(Id)
    );
END;

IF OBJECT_ID('dbo.AdminAuditLog', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.AdminAuditLog (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        AdminUserId BIGINT NOT NULL,
        Action NVARCHAR(150) NOT NULL,
        EntityType NVARCHAR(100) NOT NULL,
        EntityId NVARCHAR(100) NULL,
        OldValueJson NVARCHAR(MAX) NULL,
        NewValueJson NVARCHAR(MAX) NULL,
        IpAddress NVARCHAR(100) NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_AdminAuditLog_CreatedAt DEFAULT SYSUTCDATETIME()
    );
END;

IF OBJECT_ID('dbo.ClientCallbackLog', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ClientCallbackLog (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        ClientId BIGINT NOT NULL,
        TransactionId BIGINT NULL,
        ReferenceType NVARCHAR(50) NOT NULL,
        ReferenceId BIGINT NOT NULL,
        CallbackUrl NVARCHAR(1000) NOT NULL,
        PayloadJson NVARCHAR(MAX) NOT NULL,
        ResponseStatusCode INT NULL,
        ResponseBody NVARCHAR(MAX) NULL,
        RetryCount INT NOT NULL CONSTRAINT DF_ClientCallbackLog_RetryCount DEFAULT 0,
        Status NVARCHAR(40) NOT NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_ClientCallbackLog_CreatedAt DEFAULT SYSUTCDATETIME(),
        LastTriedAt DATETIME2 NULL,
        CONSTRAINT FK_ClientCallbackLog_Clients FOREIGN KEY (ClientId) REFERENCES dbo.Clients(Id),
        CONSTRAINT FK_ClientCallbackLog_PaymentTransaction FOREIGN KEY (TransactionId) REFERENCES dbo.PaymentTransaction(Id)
    );
END;
