IF OBJECT_ID('dbo.Clients', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Clients (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        CompanyName NVARCHAR(200) NOT NULL,
        BusinessType NVARCHAR(80) NOT NULL,
        Website NVARCHAR(300) NULL,
        Country NVARCHAR(100) NOT NULL,
        ContactName NVARCHAR(150) NOT NULL,
        ContactEmail NVARCHAR(255) NOT NULL,
        ContactPhone NVARCHAR(40) NULL,
        MonthlyVolume NVARCHAR(80) NULL,
        PreferredSettlementCurrency NVARCHAR(20) NOT NULL CONSTRAINT DF_Clients_PreferredSettlementCurrency DEFAULT 'INR',
        UsdtNetwork NVARCHAR(30) NULL,
        UsdtWalletAddress NVARCHAR(300) NULL,
        CallbackUrl NVARCHAR(1000) NULL,
        Status NVARCHAR(40) NOT NULL CONSTRAINT DF_Clients_Status DEFAULT 'PendingReview',
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Clients_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NULL
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_Clients_ContactEmail' AND object_id = OBJECT_ID('dbo.Clients'))
BEGIN
    CREATE UNIQUE INDEX UX_Clients_ContactEmail ON dbo.Clients(ContactEmail);
END;

IF OBJECT_ID('dbo.Users', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Users (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        ClientId BIGINT NULL,
        FullName NVARCHAR(150) NOT NULL,
        Email NVARCHAR(255) NOT NULL,
        PasswordHash NVARCHAR(255) NOT NULL,
        Role NVARCHAR(40) NOT NULL,
        Status NVARCHAR(40) NOT NULL CONSTRAINT DF_Users_Status DEFAULT 'Active',
        LastLoginAt DATETIME2 NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Users_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NULL,
        CONSTRAINT FK_Users_Clients FOREIGN KEY (ClientId) REFERENCES dbo.Clients(Id)
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_Users_Email' AND object_id = OBJECT_ID('dbo.Users'))
BEGIN
    CREATE UNIQUE INDEX UX_Users_Email ON dbo.Users(Email);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Users_ClientId' AND object_id = OBJECT_ID('dbo.Users'))
BEGIN
    CREATE INDEX IX_Users_ClientId ON dbo.Users(ClientId);
END;

IF OBJECT_ID('dbo.ClientApiCredential', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ClientApiCredential (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        ClientId BIGINT NOT NULL,
        ApiKey NVARCHAR(150) NOT NULL,
        ApiSecretHash NVARCHAR(255) NOT NULL,
        ApiSecretEncrypted NVARCHAR(1000) NULL,
        IsActive BIT NOT NULL CONSTRAINT DF_ClientApiCredential_IsActive DEFAULT 1,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_ClientApiCredential_CreatedAt DEFAULT SYSUTCDATETIME(),
        ExpiresAt DATETIME2 NULL,
        CONSTRAINT FK_ClientApiCredential_Clients FOREIGN KEY (ClientId) REFERENCES dbo.Clients(Id)
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_ClientApiCredential_ApiKey' AND object_id = OBJECT_ID('dbo.ClientApiCredential'))
BEGIN
    CREATE UNIQUE INDEX UX_ClientApiCredential_ApiKey ON dbo.ClientApiCredential(ApiKey);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ClientApiCredential_ClientId' AND object_id = OBJECT_ID('dbo.ClientApiCredential'))
BEGIN
    CREATE INDEX IX_ClientApiCredential_ClientId ON dbo.ClientApiCredential(ClientId);
END;
