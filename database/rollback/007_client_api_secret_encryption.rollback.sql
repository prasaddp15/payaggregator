IF COL_LENGTH('dbo.ClientApiCredential', 'ApiSecretEncrypted') IS NOT NULL
BEGIN
    ALTER TABLE dbo.ClientApiCredential
    DROP COLUMN ApiSecretEncrypted;
END;
