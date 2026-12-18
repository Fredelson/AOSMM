-- Step 18: additive migration. No existing row is deleted or rewritten.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
ALTER TABLE [dbo].[User] ADD
    [failedLoginCount] INT NOT NULL CONSTRAINT [User_failedLoginCount_df] DEFAULT 0,
    [lockedUntil] DATETIME2 NULL,
    [mustChangePassword] BIT NOT NULL CONSTRAINT [User_mustChangePassword_df] DEFAULT 0,
    [lastLoginAt] DATETIME2 NULL;
ALTER TABLE [dbo].[RefreshSession] ADD [lastUsedAt] DATETIME2 NULL;
CREATE TABLE [dbo].[RotatedRefreshToken] (
    [tokenHash] NVARCHAR(128) NOT NULL,
    [sessionId] NVARCHAR(36) NOT NULL,
    [usedAt] DATETIME2 NOT NULL CONSTRAINT [RotatedRefreshToken_usedAt_df] DEFAULT SYSUTCDATETIME(),
    CONSTRAINT [RotatedRefreshToken_pkey] PRIMARY KEY CLUSTERED ([tokenHash]),
    CONSTRAINT [RotatedRefreshToken_sessionId_fkey] FOREIGN KEY ([sessionId]) REFERENCES [dbo].[RefreshSession]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION
);
CREATE INDEX [RotatedRefreshToken_sessionId_idx] ON [dbo].[RotatedRefreshToken]([sessionId]);
COMMIT TRANSACTION;
