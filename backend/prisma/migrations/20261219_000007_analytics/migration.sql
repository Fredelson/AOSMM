-- Step 23: historical observations and opt-in read-only sync, additive only.
SET XACT_ABORT ON;
BEGIN TRY
 BEGIN TRANSACTION;
 CREATE TABLE [dbo].[AnalyticsPostSnapshot] (
  [id] NVARCHAR(36) NOT NULL,
  [targetId] NVARCHAR(36) NOT NULL,
  [source] NVARCHAR(16) NOT NULL,
  [actorId] NVARCHAR(36) NULL,
  [measuredAt] DATETIME2 NOT NULL,
  [capturedAt] DATETIME2 NOT NULL CONSTRAINT [AnalyticsPostSnapshot_capturedAt_df] DEFAULT SYSUTCDATETIME(),
  [likes] BIGINT NULL,
  [reactions] BIGINT NULL,
  [comments] BIGINT NULL,
  [shares] BIGINT NULL,
  [reposts] BIGINT NULL,
  [quotes] BIGINT NULL,
  [views] BIGINT NULL,
  [reach] BIGINT NULL,
  [impressions] BIGINT NULL,
  [saves] BIGINT NULL,
  [clicks] BIGINT NULL,
  CONSTRAINT [AnalyticsPostSnapshot_pkey] PRIMARY KEY CLUSTERED ([id]),
  CONSTRAINT [AnalyticsPostSnapshot_targetId_fkey] FOREIGN KEY ([targetId]) REFERENCES [dbo].[PublicationDispatch]([targetId]),
  CONSTRAINT [AnalyticsPostSnapshot_actorId_fkey] FOREIGN KEY ([actorId]) REFERENCES [dbo].[User]([id]),
  CONSTRAINT [AnalyticsPostSnapshot_source_ck] CHECK (([source]=N'MANUAL' AND [actorId] IS NOT NULL) OR ([source]=N'API' AND [actorId] IS NULL)),
  CONSTRAINT [AnalyticsPostSnapshot_counts_ck] CHECK ((([likes] IS NULL OR [likes] BETWEEN 0 AND 9007199254740991) AND ([reactions] IS NULL OR [reactions] BETWEEN 0 AND 9007199254740991) AND ([comments] IS NULL OR [comments] BETWEEN 0 AND 9007199254740991) AND ([shares] IS NULL OR [shares] BETWEEN 0 AND 9007199254740991) AND ([reposts] IS NULL OR [reposts] BETWEEN 0 AND 9007199254740991) AND ([quotes] IS NULL OR [quotes] BETWEEN 0 AND 9007199254740991) AND ([views] IS NULL OR [views] BETWEEN 0 AND 9007199254740991) AND ([reach] IS NULL OR [reach] BETWEEN 0 AND 9007199254740991) AND ([impressions] IS NULL OR [impressions] BETWEEN 0 AND 9007199254740991) AND ([saves] IS NULL OR [saves] BETWEEN 0 AND 9007199254740991) AND ([clicks] IS NULL OR [clicks] BETWEEN 0 AND 9007199254740991)) AND ([likes] IS NOT NULL OR [reactions] IS NOT NULL OR [comments] IS NOT NULL OR [shares] IS NOT NULL OR [reposts] IS NOT NULL OR [quotes] IS NOT NULL OR [views] IS NOT NULL OR [reach] IS NOT NULL OR [impressions] IS NOT NULL OR [saves] IS NOT NULL OR [clicks] IS NOT NULL))
 );
 CREATE TABLE [dbo].[AnalyticsAccountSnapshot] (
  [id] NVARCHAR(36) NOT NULL,
  [platformId] NVARCHAR(24) NOT NULL,
  [accountId] NVARCHAR(180) NOT NULL,
  [source] NVARCHAR(16) NOT NULL,
  [actorId] NVARCHAR(36) NULL,
  [measuredAt] DATETIME2 NOT NULL,
  [capturedAt] DATETIME2 NOT NULL CONSTRAINT [AnalyticsAccountSnapshot_capturedAt_df] DEFAULT SYSUTCDATETIME(),
  [followers] BIGINT NOT NULL,
  CONSTRAINT [AnalyticsAccountSnapshot_pkey] PRIMARY KEY CLUSTERED ([id]),
  CONSTRAINT [AnalyticsAccountSnapshot_platformId_fkey] FOREIGN KEY ([platformId]) REFERENCES [dbo].[SocialPlatform]([id]),
  CONSTRAINT [AnalyticsAccountSnapshot_actorId_fkey] FOREIGN KEY ([actorId]) REFERENCES [dbo].[User]([id]),
  CONSTRAINT [AnalyticsAccountSnapshot_source_ck] CHECK (([source]=N'MANUAL' AND [actorId] IS NOT NULL) OR ([source]=N'API' AND [actorId] IS NULL)),
  CONSTRAINT [AnalyticsAccountSnapshot_counts_ck] CHECK ([followers] BETWEEN 0 AND 9007199254740991)
 );
 CREATE TABLE [dbo].[AnalyticsControl] (
  [id] NVARCHAR(16) NOT NULL, [enabled] BIT NOT NULL CONSTRAINT [AnalyticsControl_enabled_df] DEFAULT 0,
  [version] INT NOT NULL CONSTRAINT [AnalyticsControl_version_df] DEFAULT 1,
  [actorId] NVARCHAR(36) NULL, [cursor] NVARCHAR(36) NULL, [runId] NVARCHAR(36) NULL,
  [leaseUntil] DATETIME2 NULL, [nextRunAt] DATETIME2 NULL, [lastRunAt] DATETIME2 NULL,
  [lastResult] NVARCHAR(180) NULL, [updatedAt] DATETIME2 NOT NULL,
  CONSTRAINT [AnalyticsControl_pkey] PRIMARY KEY CLUSTERED ([id]),
  CONSTRAINT [AnalyticsControl_actorId_fkey] FOREIGN KEY ([actorId]) REFERENCES [dbo].[User]([id]),
  CONSTRAINT [AnalyticsControl_ck] CHECK ([id]=N'global' AND [version]>0 AND (([runId] IS NULL AND [leaseUntil] IS NULL) OR ([runId] IS NOT NULL AND [leaseUntil] IS NOT NULL)) AND ([enabled]=0 OR [actorId] IS NOT NULL))
 );
 EXEC sys.sp_executesql N'CREATE UNIQUE NONCLUSTERED INDEX [AnalyticsPostSnapshot_targetId_source_measuredAt_key] ON [dbo].[AnalyticsPostSnapshot]([targetId],[source],[measuredAt]);
 CREATE INDEX [AnalyticsPostSnapshot_source_measuredAt_idx] ON [dbo].[AnalyticsPostSnapshot]([source],[measuredAt]);
 CREATE UNIQUE NONCLUSTERED INDEX [AnalyticsAccountSnapshot_platformId_accountId_source_measuredAt_key] ON [dbo].[AnalyticsAccountSnapshot]([platformId],[accountId],[source],[measuredAt]);
 CREATE INDEX [AnalyticsAccountSnapshot_source_measuredAt_idx] ON [dbo].[AnalyticsAccountSnapshot]([source],[measuredAt]);
 INSERT INTO [dbo].[AnalyticsControl]([id],[updatedAt]) VALUES(N''global'',SYSUTCDATETIME());';
 COMMIT TRANSACTION;
END TRY
BEGIN CATCH
 IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
 THROW;
END CATCH;
