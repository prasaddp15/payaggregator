IF OBJECT_ID('dbo.ErrorLog', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ErrorLog (
        Id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        RequestId NVARCHAR(100) NULL,
        Method NVARCHAR(20) NULL,
        Path NVARCHAR(1000) NULL,
        StatusCode INT NULL,
        ErrorName NVARCHAR(150) NULL,
        Message NVARCHAR(1000) NOT NULL,
        StackTrace NVARCHAR(MAX) NULL,
        UserId BIGINT NULL,
        ClientId BIGINT NULL,
        IpAddress NVARCHAR(100) NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_ErrorLog_CreatedAt DEFAULT SYSUTCDATETIME()
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ErrorLog_RequestId' AND object_id = OBJECT_ID('dbo.ErrorLog'))
BEGIN
    CREATE INDEX IX_ErrorLog_RequestId ON dbo.ErrorLog(RequestId);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_ErrorLog_CreatedAt' AND object_id = OBJECT_ID('dbo.ErrorLog'))
BEGIN
    CREATE INDEX IX_ErrorLog_CreatedAt ON dbo.ErrorLog(CreatedAt);
END;
