IF EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = 'UX_ClientLedger_Reference_EntryType'
      AND object_id = OBJECT_ID('dbo.ClientLedger')
)
BEGIN
    DROP INDEX UX_ClientLedger_Reference_EntryType ON dbo.ClientLedger;
END;
