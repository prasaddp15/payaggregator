IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = 'UX_ClientLedger_Reference_EntryType'
      AND object_id = OBJECT_ID('dbo.ClientLedger')
)
AND NOT EXISTS (
    SELECT ReferenceType, ReferenceId, EntryType
    FROM dbo.ClientLedger
    GROUP BY ReferenceType, ReferenceId, EntryType
    HAVING COUNT(*) > 1
)
BEGIN
    CREATE UNIQUE INDEX UX_ClientLedger_Reference_EntryType
    ON dbo.ClientLedger(ReferenceType, ReferenceId, EntryType);
END;
