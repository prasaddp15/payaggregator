IF COL_LENGTH('dbo.ClientApiCredential', 'ApiSecretEncrypted') IS NULL
BEGIN
    ALTER TABLE dbo.ClientApiCredential
    ADD ApiSecretEncrypted NVARCHAR(1000) NULL;
END;
