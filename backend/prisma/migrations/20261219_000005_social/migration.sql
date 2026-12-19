-- Step 21: credential slots only, not connected accounts or publication jobs.
SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;
    CREATE TABLE [dbo].[SocialConnection] (
        [platformId] NVARCHAR(24) NOT NULL,
        [externalAccountId] NVARCHAR(180) NULL,
        [displayName] NVARCHAR(180) NULL,
        [encryptedToken] NVARCHAR(MAX) NULL,
        [status] NVARCHAR(24) NOT NULL,
        [version] INT NOT NULL CONSTRAINT [SocialConnection_version_df] DEFAULT 1,
        [lastCheckedAt] DATETIME2 NULL,
        [updatedAt] DATETIME2 NOT NULL,
        CONSTRAINT [SocialConnection_pkey] PRIMARY KEY CLUSTERED ([platformId]),
        CONSTRAINT [SocialConnection_platformId_fkey] FOREIGN KEY ([platformId]) REFERENCES [dbo].[SocialPlatform]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION,
        CONSTRAINT [SocialConnection_platform_ck] CHECK ([platformId] IN (N'facebook',N'instagram',N'threads')),
        CONSTRAINT [SocialConnection_version_ck] CHECK ([version]>0),
        CONSTRAINT [SocialConnection_state_ck] CHECK (
            ([status]=N'DISCONNECTED' AND [externalAccountId] IS NULL AND [displayName] IS NULL AND [encryptedToken] IS NULL AND [lastCheckedAt] IS NULL)
            OR ([status] IN (N'VERIFIED',N'REAUTH_REQUIRED',N'UNAVAILABLE') AND [externalAccountId] IS NOT NULL AND [displayName] IS NOT NULL AND [encryptedToken] IS NOT NULL AND [lastCheckedAt] IS NOT NULL))
    );
    EXEC sys.sp_executesql N'
        INSERT INTO [dbo].[SocialConnection]([platformId],[status],[version],[updatedAt])
        VALUES (N''facebook'',N''DISCONNECTED'',1,SYSUTCDATETIME()),(N''instagram'',N''DISCONNECTED'',1,SYSUTCDATETIME()),(N''threads'',N''DISCONNECTED'',1,SYSUTCDATETIME());';
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
