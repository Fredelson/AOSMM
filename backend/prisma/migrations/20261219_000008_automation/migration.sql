-- Step 24: additive opt-in local notification outbox, no publication mutations.
SET XACT_ABORT ON;
BEGIN TRY
 BEGIN TRANSACTION;
 CREATE TABLE [dbo].[AutomationControl] (
  [id] NVARCHAR(16) NOT NULL,
  [enabled] BIT NOT NULL CONSTRAINT [AutomationControl_enabled_df] DEFAULT 0,
  [version] INT NOT NULL CONSTRAINT [AutomationControl_version_df] DEFAULT 1,
  [actorId] NVARCHAR(36) NULL,
  [encryptedKey] NVARCHAR(600) NULL,
  [enabledAt] DATETIME2 NULL,
  [approvalAlerts] BIT NOT NULL CONSTRAINT [AutomationControl_approvalAlerts_df] DEFAULT 1,
  [publishingAlerts] BIT NOT NULL CONSTRAINT [AutomationControl_publishingAlerts_df] DEFAULT 1,
  [analyticsAlerts] BIT NOT NULL CONSTRAINT [AutomationControl_analyticsAlerts_df] DEFAULT 0,
  [updatedAt] DATETIME2 NOT NULL,
  CONSTRAINT [AutomationControl_pkey] PRIMARY KEY CLUSTERED ([id]),
  CONSTRAINT [AutomationControl_actorId_fkey] FOREIGN KEY ([actorId]) REFERENCES [dbo].[User]([id]),
  CONSTRAINT [AutomationControl_ck] CHECK ([id]=N'global' AND [version]>0 AND ([enabled]=0 OR ([actorId] IS NOT NULL AND [encryptedKey] IS NOT NULL AND [enabledAt] IS NOT NULL)))
 );
 CREATE TABLE [dbo].[AutomationJob] (
  [eventId] NVARCHAR(36) NOT NULL,
  [configurationVersion] INT NOT NULL,
  [state] NVARCHAR(20) NOT NULL CONSTRAINT [AutomationJob_state_df] DEFAULT N'PENDING',
  [attempts] INT NOT NULL CONSTRAINT [AutomationJob_attempts_df] DEFAULT 0,
  [reason] NVARCHAR(80) NOT NULL,
  [createdAt] DATETIME2 NOT NULL CONSTRAINT [AutomationJob_createdAt_df] DEFAULT SYSUTCDATETIME(),
  [updatedAt] DATETIME2 NOT NULL,
  CONSTRAINT [AutomationJob_pkey] PRIMARY KEY CLUSTERED ([eventId]),
  CONSTRAINT [AutomationJob_eventId_fkey] FOREIGN KEY ([eventId]) REFERENCES [dbo].[AuditEvent]([id]),
  CONSTRAINT [AutomationJob_ck] CHECK ([configurationVersion]>0 AND [attempts] BETWEEN 0 AND 3 AND [state] IN (N'PENDING',N'SENDING',N'DELIVERED',N'UNCERTAIN',N'FAILED',N'CANCELLED') AND ([state] NOT IN (N'SENDING',N'DELIVERED',N'UNCERTAIN',N'FAILED') OR [attempts]>0))
 );
 EXEC sys.sp_executesql N'CREATE INDEX [AutomationJob_state_configurationVersion_createdAt_idx] ON [dbo].[AutomationJob]([state],[configurationVersion],[createdAt]);
 CREATE INDEX [AuditEvent_action_createdAt_idx] ON [dbo].[AuditEvent]([action],[createdAt]);
 INSERT INTO [dbo].[AutomationControl]([id],[updatedAt]) VALUES(N''global'',SYSUTCDATETIME());';
 COMMIT TRANSACTION;
END TRY
BEGIN CATCH
 IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
 THROW;
END CATCH;
