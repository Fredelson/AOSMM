-- Additive Step 25–27 migration: disabled AI control and bounded listing indexes.
SET XACT_ABORT ON;
BEGIN TRY
 BEGIN TRANSACTION;
 CREATE TABLE [dbo].[AiControl] (
  [id] NVARCHAR(16) NOT NULL,
  [enabled] BIT NOT NULL CONSTRAINT [AiControl_enabled_df] DEFAULT 0,
  [model] NVARCHAR(120) NULL,
  [version] INT NOT NULL CONSTRAINT [AiControl_version_df] DEFAULT 1,
  [actorId] NVARCHAR(36) NULL,
  [updatedAt] DATETIME2 NOT NULL,
  CONSTRAINT [AiControl_pkey] PRIMARY KEY CLUSTERED ([id]),
  CONSTRAINT [AiControl_actorId_fkey] FOREIGN KEY ([actorId]) REFERENCES [dbo].[User]([id]),
  CONSTRAINT [AiControl_ck] CHECK ([id]=N'global' AND [version]>0 AND ([enabled]=0 OR ([model] IS NOT NULL AND [actorId] IS NOT NULL)))
 );
 EXEC sys.sp_executesql N'INSERT INTO [dbo].[AiControl]([id],[updatedAt]) VALUES(N''global'',SYSUTCDATETIME());
 CREATE INDEX [AuditEvent_createdAt_idx] ON [dbo].[AuditEvent]([createdAt]);
 CREATE INDEX [AutomationJob_createdAt_eventId_idx] ON [dbo].[AutomationJob]([createdAt],[eventId]);';
 COMMIT TRANSACTION;
END TRY
BEGIN CATCH
 IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
 THROW;
END CATCH;
