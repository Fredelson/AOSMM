-- Durable execution evidence. Existing posts, queues and legacy jobs are untouched.
SET XACT_ABORT ON;
BEGIN TRY
 BEGIN TRANSACTION;
 CREATE TABLE [dbo].[PublicationDispatch] (
  [targetId] NVARCHAR(36) NOT NULL,
  [actorId] NVARCHAR(36) NOT NULL,
  [accountId] NVARCHAR(180) NULL,
  [connectionVersion] INT NULL,
  [state] NVARCHAR(32) NOT NULL,
  [version] INT NOT NULL CONSTRAINT [PublicationDispatch_version_df] DEFAULT 1,
  [reason] NVARCHAR(80) NOT NULL,
  [externalPostId] NVARCHAR(200) NULL,
  [createdAt] DATETIME2 NOT NULL CONSTRAINT [PublicationDispatch_createdAt_df] DEFAULT SYSUTCDATETIME(),
  [updatedAt] DATETIME2 NOT NULL,
  CONSTRAINT [PublicationDispatch_pkey] PRIMARY KEY CLUSTERED ([targetId]),
  CONSTRAINT [PublicationDispatch_targetId_fkey] FOREIGN KEY ([targetId]) REFERENCES [dbo].[QueuePlan]([targetId]),
  CONSTRAINT [PublicationDispatch_actorId_fkey] FOREIGN KEY ([actorId]) REFERENCES [dbo].[User]([id]),
  CONSTRAINT [PublicationDispatch_state_ck] CHECK (
   ([state] IN (N'ARMED',N'BLOCKED',N'CANCELLED',N'SENDING',N'UNCERTAIN') AND [externalPostId] IS NULL AND [accountId] IS NOT NULL AND [connectionVersion]>0 AND [connectionVersion] IS NOT NULL)
   OR ([state]=N'PUBLISHED' AND [externalPostId] IS NOT NULL AND [accountId] IS NOT NULL AND [connectionVersion]>0 AND [connectionVersion] IS NOT NULL)
   OR ([state]=N'MANUAL' AND [accountId] IS NULL AND [connectionVersion] IS NULL AND [externalPostId] IS NULL)
   OR ([state]=N'MANUAL_RECORDED' AND [accountId] IS NULL AND [connectionVersion] IS NULL AND [externalPostId] IS NOT NULL)
  ),
  CONSTRAINT [PublicationDispatch_version_ck] CHECK ([version]>0)
 );
 EXEC sys.sp_executesql N'CREATE INDEX [PublicationDispatch_state_updatedAt_idx] ON [dbo].[PublicationDispatch]([state],[updatedAt]);';
 COMMIT TRANSACTION;
END TRY
BEGIN CATCH
 IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
 THROW;
END CATCH;
