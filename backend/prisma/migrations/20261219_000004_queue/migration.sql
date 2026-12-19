-- Step 20: durable approval-bound planning only. PublicationJob remains untouched.
SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;
    CREATE TABLE [dbo].[QueueControl] (
        [id] NVARCHAR(16) NOT NULL,
        [paused] BIT NOT NULL CONSTRAINT [QueueControl_paused_df] DEFAULT 0,
        [version] INT NOT NULL CONSTRAINT [QueueControl_version_df] DEFAULT 1,
        [scanCursor] NVARCHAR(36) NULL,
        [lastTickAt] DATETIME2 NULL,
        [updatedAt] DATETIME2 NOT NULL,
        CONSTRAINT [QueueControl_pkey] PRIMARY KEY CLUSTERED ([id]),
        CONSTRAINT [QueueControl_singleton_ck] CHECK ([id]=N'global' AND [version]>0)
    );
    CREATE TABLE [dbo].[QueuePlan] (
        [targetId] NVARCHAR(36) NOT NULL,
        [revisionId] NVARCHAR(36) NOT NULL,
        [platformId] NVARCHAR(24) NOT NULL,
        [approvalId] NVARCHAR(36) NOT NULL,
        [approvalDecision] NVARCHAR(24) NOT NULL CONSTRAINT [QueuePlan_approvalDecision_df] DEFAULT N'APPROVED',
        [dueAt] DATETIME2 NOT NULL,
        [expiresAt] DATETIME2 NULL,
        [state] NVARCHAR(24) NOT NULL,
        [reason] NVARCHAR(80) NOT NULL,
        [createdAt] DATETIME2 NOT NULL CONSTRAINT [QueuePlan_createdAt_df] DEFAULT SYSUTCDATETIME(),
        [updatedAt] DATETIME2 NOT NULL,
        CONSTRAINT [QueuePlan_pkey] PRIMARY KEY CLUSTERED ([targetId]),
        CONSTRAINT [QueuePlan_approval_ck] CHECK ([approvalDecision]=N'APPROVED'),
        CONSTRAINT [QueuePlan_state_ck] CHECK ([state] IN (N'WAITING',N'DUE',N'PAUSED',N'MANUAL_REQUIRED',N'EXPIRED',N'INVALIDATED')),
        CONSTRAINT [QueuePlan_targetId_revisionId_platformId_fkey] FOREIGN KEY ([targetId],[revisionId],[platformId]) REFERENCES [dbo].[PostTarget]([id],[revisionId],[platformId]) ON DELETE NO ACTION ON UPDATE NO ACTION,
        CONSTRAINT [QueuePlan_approvalId_revisionId_approvalDecision_fkey] FOREIGN KEY ([approvalId],[revisionId],[approvalDecision]) REFERENCES [dbo].[ApprovalDecision]([id],[revisionId],[decision]) ON DELETE NO ACTION ON UPDATE NO ACTION
    );
    -- Compile dependent statements only after the new tables exist.
    EXEC sys.sp_executesql N'
        CREATE INDEX [QueuePlan_state_dueAt_idx] ON [dbo].[QueuePlan]([state],[dueAt]);
        CREATE INDEX [QueuePlan_revisionId_idx] ON [dbo].[QueuePlan]([revisionId]);
        INSERT INTO [dbo].[QueueControl]([id],[paused],[version],[updatedAt]) VALUES (N''global'',0,1,SYSUTCDATETIME());';
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
