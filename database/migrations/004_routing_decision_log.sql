IF OBJECT_ID('dbo.GatewayRoutingDecisionLog', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.GatewayRoutingDecisionLog (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        ClientId BIGINT NOT NULL,
        PlayerId NVARCHAR(150) NULL,
        TransactionType NVARCHAR(30) NOT NULL,
        Currency NVARCHAR(20) NOT NULL,
        Amount DECIMAL(18,2) NOT NULL,
        RequestedTrafficType NVARCHAR(30) NULL,
        DetectedTrafficType NVARCHAR(30) NOT NULL,
        RoutingRuleId BIGINT NULL,
        GatewayId BIGINT NULL,
        GatewayCode NVARCHAR(50) NULL,
        IsFallback BIT NOT NULL CONSTRAINT DF_GatewayRoutingDecisionLog_IsFallback DEFAULT 0,
        DecisionStatus NVARCHAR(40) NOT NULL,
        DecisionReason NVARCHAR(1000) NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_GatewayRoutingDecisionLog_CreatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_GatewayRoutingDecisionLog_Clients FOREIGN KEY (ClientId) REFERENCES dbo.Clients(Id),
        CONSTRAINT FK_GatewayRoutingDecisionLog_GatewayProvider FOREIGN KEY (GatewayId) REFERENCES dbo.GatewayProvider(Id),
        CONSTRAINT FK_GatewayRoutingDecisionLog_GatewayRoutingRule FOREIGN KEY (RoutingRuleId) REFERENCES dbo.GatewayRoutingRule(Id)
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_GatewayRoutingDecisionLog_Client_Date' AND object_id = OBJECT_ID('dbo.GatewayRoutingDecisionLog'))
BEGIN
    CREATE INDEX IX_GatewayRoutingDecisionLog_Client_Date ON dbo.GatewayRoutingDecisionLog(ClientId, CreatedAt);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_GatewayRoutingDecisionLog_Gateway_Date' AND object_id = OBJECT_ID('dbo.GatewayRoutingDecisionLog'))
BEGIN
    CREATE INDEX IX_GatewayRoutingDecisionLog_Gateway_Date ON dbo.GatewayRoutingDecisionLog(GatewayId, CreatedAt);
END;

