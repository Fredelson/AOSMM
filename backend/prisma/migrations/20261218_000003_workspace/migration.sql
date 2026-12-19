-- Step 19 additive workspace metadata. Existing Step 17/18 rows remain unchanged.
-- SQL Server compiles a batch before executing it: add columns first and compile
-- all dependent index/constraint DDL in a subsequent execution batch.
-- sp_executesql shares the connection and the enclosing transaction; no GO or
-- intermediate commit is required. The statements are fixed migration literals.
SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;
    ALTER TABLE [dbo].[MediaAsset] ADD
        [workspaceManaged] BIT NOT NULL CONSTRAINT [MediaAsset_workspaceManaged_df] DEFAULT 0,
        [displayName] NVARCHAR(200) NULL,
        [sourceLastModified] BIGINT NULL,
        [archivedAt] DATETIME2 NULL,
        [workspaceVersion] INT NOT NULL CONSTRAINT [MediaAsset_workspaceVersion_df] DEFAULT 0;
    ALTER TABLE [dbo].[Post] ADD
        [workspaceOwnerId] NVARCHAR(36) NULL,
        [workspaceStatus] NVARCHAR(24) NULL,
        [workspaceVersion] INT NOT NULL CONSTRAINT [Post_workspaceVersion_df] DEFAULT 0,
        [workspaceHistoryJson] NVARCHAR(MAX) NULL,
        [workspaceSourceKey] NVARCHAR(200) NULL,
        [workspaceLegacyJson] NVARCHAR(MAX) NULL;
    ALTER TABLE [dbo].[PostRevision] ADD [workspaceJson] NVARCHAR(MAX) NULL;

    -- Compile only after every new column exists, while still in the transaction.
    EXEC sys.sp_executesql N'
        CREATE INDEX [MediaAsset_workspaceManaged_archivedAt_id_idx] ON [dbo].[MediaAsset]([workspaceManaged],[archivedAt],[id]);
        ALTER TABLE [dbo].[Post] WITH CHECK ADD CONSTRAINT [Post_workspaceOwnerId_fkey]
            FOREIGN KEY ([workspaceOwnerId]) REFERENCES [dbo].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;
        CREATE INDEX [Post_workspaceOwnerId_archivedAt_id_idx] ON [dbo].[Post]([workspaceOwnerId],[archivedAt],[id]);
        ALTER TABLE [dbo].[Post] WITH CHECK ADD CONSTRAINT [Post_workspace_status_ck]
            CHECK (([workspaceOwnerId] IS NULL AND [workspaceStatus] IS NULL) OR
            ([workspaceOwnerId] IS NOT NULL AND [workspaceStatus] IS NOT NULL
            AND [workspaceStatus] IN (N''draft'',N''pendingApproval'',N''approved'',N''scheduled'',N''rejected'')));
        ALTER TABLE [dbo].[Post] WITH CHECK ADD CONSTRAINT [Post_workspace_history_json_ck]
            CHECK ([workspaceHistoryJson] IS NULL OR ISJSON([workspaceHistoryJson])=1);
        ALTER TABLE [dbo].[Post] WITH CHECK ADD CONSTRAINT [Post_workspace_legacy_json_ck]
            CHECK ([workspaceLegacyJson] IS NULL OR ISJSON([workspaceLegacyJson])=1);
        ALTER TABLE [dbo].[PostRevision] WITH CHECK ADD CONSTRAINT [PostRevision_workspace_json_ck]
            CHECK ([workspaceJson] IS NULL OR ISJSON([workspaceJson])=1);';
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
