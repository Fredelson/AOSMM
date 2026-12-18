BEGIN TRY

BEGIN TRAN;

-- CreateSchema
IF NOT EXISTS (SELECT * FROM sys.schemas WHERE name = N'dbo') EXEC sp_executesql N'CREATE SCHEMA [dbo];';

-- CreateTable
CREATE TABLE [dbo].[Role] (
    [id] NVARCHAR(32) NOT NULL,
    [description] NVARCHAR(200) NOT NULL,
    CONSTRAINT [Role_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[User] (
    [id] NVARCHAR(36) NOT NULL,
    [email] NVARCHAR(254) NOT NULL,
    [displayName] NVARCHAR(120) NOT NULL,
    [passwordHash] NVARCHAR(255) NOT NULL,
    [enabled] BIT NOT NULL CONSTRAINT [User_enabled_df] DEFAULT 0,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [User_createdAt_df] DEFAULT SYSUTCDATETIME(),
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [User_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [User_email_key] UNIQUE NONCLUSTERED ([email])
);

-- CreateTable
CREATE TABLE [dbo].[UserRole] (
    [userId] NVARCHAR(36) NOT NULL,
    [roleId] NVARCHAR(32) NOT NULL,
    CONSTRAINT [UserRole_pkey] PRIMARY KEY CLUSTERED ([userId],[roleId])
);

-- CreateTable
CREATE TABLE [dbo].[RefreshSession] (
    [id] NVARCHAR(36) NOT NULL,
    [userId] NVARCHAR(36) NOT NULL,
    [tokenHash] NVARCHAR(128) NOT NULL,
    [expiresAt] DATETIME2 NOT NULL,
    [revokedAt] DATETIME2,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [RefreshSession_createdAt_df] DEFAULT SYSUTCDATETIME(),
    CONSTRAINT [RefreshSession_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [RefreshSession_tokenHash_key] UNIQUE NONCLUSTERED ([tokenHash])
);

-- CreateTable
CREATE TABLE [dbo].[BrandSettings] (
    [id] NVARCHAR(32) NOT NULL,
    [companyName] NVARCHAR(180) NOT NULL,
    [timezone] NVARCHAR(64) NOT NULL,
    [settingsJson] NVARCHAR(max),
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [BrandSettings_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[SocialPlatform] (
    [id] NVARCHAR(24) NOT NULL,
    [displayName] NVARCHAR(64) NOT NULL,
    [manualOnly] BIT NOT NULL CONSTRAINT [SocialPlatform_manualOnly_df] DEFAULT 0,
    CONSTRAINT [SocialPlatform_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[SocialAccount] (
    [id] NVARCHAR(36) NOT NULL,
    [platformId] NVARCHAR(24) NOT NULL,
    [externalAccountId] NVARCHAR(180) NOT NULL,
    [displayName] NVARCHAR(180) NOT NULL,
    [status] NVARCHAR(32) NOT NULL CONSTRAINT [SocialAccount_status_df] DEFAULT 'DISCONNECTED',
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [SocialAccount_createdAt_df] DEFAULT SYSUTCDATETIME(),
    CONSTRAINT [SocialAccount_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [SocialAccount_platformId_externalAccountId_key] UNIQUE NONCLUSTERED ([platformId],[externalAccountId]),
    CONSTRAINT [SocialAccount_id_platformId_key] UNIQUE NONCLUSTERED ([id],[platformId])
);

-- CreateTable
CREATE TABLE [dbo].[MediaAsset] (
    [id] NVARCHAR(36) NOT NULL,
    [uploadedById] NVARCHAR(36) NOT NULL,
    [originalName] NVARCHAR(255) NOT NULL,
    [storageKey] NVARCHAR(350) NOT NULL,
    [contentType] NVARCHAR(100) NOT NULL,
    [sizeBytes] BIGINT NOT NULL,
    [sha256] CHAR(64) NOT NULL,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [MediaAsset_createdAt_df] DEFAULT SYSUTCDATETIME(),
    CONSTRAINT [MediaAsset_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [MediaAsset_storageKey_key] UNIQUE NONCLUSTERED ([storageKey])
);

-- CreateTable
CREATE TABLE [dbo].[Post] (
    [id] NVARCHAR(36) NOT NULL,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Post_createdAt_df] DEFAULT SYSUTCDATETIME(),
    [updatedAt] DATETIME2 NOT NULL,
    [archivedAt] DATETIME2,
    CONSTRAINT [Post_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[PostRevision] (
    [id] NVARCHAR(36) NOT NULL,
    [postId] NVARCHAR(36) NOT NULL,
    [authorId] NVARCHAR(36) NOT NULL,
    [revisionNumber] INT NOT NULL,
    [title] NVARCHAR(100) NOT NULL,
    [contentType] NVARCHAR(24) NOT NULL,
    [caption] NVARCHAR(max) NOT NULL,
    [campaign] NVARCHAR(160),
    [expiresAt] DATETIME2,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [PostRevision_createdAt_df] DEFAULT SYSUTCDATETIME(),
    CONSTRAINT [PostRevision_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [PostRevision_postId_revisionNumber_key] UNIQUE NONCLUSTERED ([postId],[revisionNumber])
);

-- CreateTable
CREATE TABLE [dbo].[RevisionMedia] (
    [revisionId] NVARCHAR(36) NOT NULL,
    [mediaId] NVARCHAR(36) NOT NULL,
    [position] INT NOT NULL,
    CONSTRAINT [RevisionMedia_pkey] PRIMARY KEY CLUSTERED ([revisionId],[mediaId]),
    CONSTRAINT [RevisionMedia_revisionId_position_key] UNIQUE NONCLUSTERED ([revisionId],[position])
);

-- CreateTable
CREATE TABLE [dbo].[PostTarget] (
    [id] NVARCHAR(36) NOT NULL,
    [revisionId] NVARCHAR(36) NOT NULL,
    [platformId] NVARCHAR(24) NOT NULL,
    [caption] NVARCHAR(max),
    [scheduledAt] DATETIME2,
    CONSTRAINT [PostTarget_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [PostTarget_revisionId_platformId_key] UNIQUE NONCLUSTERED ([revisionId],[platformId]),
    CONSTRAINT [PostTarget_id_revisionId_platformId_key] UNIQUE NONCLUSTERED ([id],[revisionId],[platformId])
);

-- CreateTable
CREATE TABLE [dbo].[ApprovalDecision] (
    [id] NVARCHAR(36) NOT NULL,
    [revisionId] NVARCHAR(36) NOT NULL,
    [reviewerId] NVARCHAR(36) NOT NULL,
    [decision] NVARCHAR(24) NOT NULL,
    [notes] NVARCHAR(max),
    [decidedAt] DATETIME2 NOT NULL CONSTRAINT [ApprovalDecision_decidedAt_df] DEFAULT SYSUTCDATETIME(),
    CONSTRAINT [ApprovalDecision_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [ApprovalDecision_id_revisionId_decision_key] UNIQUE NONCLUSTERED ([id],[revisionId],[decision])
);

-- CreateTable
CREATE TABLE [dbo].[PublicationJob] (
    [id] NVARCHAR(36) NOT NULL,
    [targetId] NVARCHAR(36) NOT NULL,
    [revisionId] NVARCHAR(36) NOT NULL,
    [platformId] NVARCHAR(24) NOT NULL,
    [accountId] NVARCHAR(36) NOT NULL,
    [approvalId] NVARCHAR(36) NOT NULL,
    [approvalDecision] NVARCHAR(24) NOT NULL CONSTRAINT [PublicationJob_approvalDecision_df] DEFAULT 'APPROVED',
    [idempotencyKey] NVARCHAR(128) NOT NULL,
    [state] NVARCHAR(32) NOT NULL CONSTRAINT [PublicationJob_state_df] DEFAULT 'QUEUED',
    [scheduledAt] DATETIME2 NOT NULL,
    [externalPostId] NVARCHAR(200),
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [PublicationJob_createdAt_df] DEFAULT SYSUTCDATETIME(),
    CONSTRAINT [PublicationJob_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [PublicationJob_idempotencyKey_key] UNIQUE NONCLUSTERED ([idempotencyKey])
);

-- CreateTable
CREATE TABLE [dbo].[PublicationAttempt] (
    [id] NVARCHAR(36) NOT NULL,
    [jobId] NVARCHAR(36) NOT NULL,
    [attemptNumber] INT NOT NULL,
    [result] NVARCHAR(32) NOT NULL,
    [errorCode] NVARCHAR(100),
    [attemptedAt] DATETIME2 NOT NULL CONSTRAINT [PublicationAttempt_attemptedAt_df] DEFAULT SYSUTCDATETIME(),
    CONSTRAINT [PublicationAttempt_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [PublicationAttempt_jobId_attemptNumber_key] UNIQUE NONCLUSTERED ([jobId],[attemptNumber])
);

-- CreateTable
CREATE TABLE [dbo].[PostMetric] (
    [id] NVARCHAR(36) NOT NULL,
    [jobId] NVARCHAR(36) NOT NULL,
    [capturedAt] DATETIME2 NOT NULL,
    [impressions] BIGINT,
    [reach] BIGINT,
    [likes] BIGINT,
    [comments] BIGINT,
    [shares] BIGINT,
    [clicks] BIGINT,
    [views] BIGINT,
    CONSTRAINT [PostMetric_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [PostMetric_jobId_capturedAt_key] UNIQUE NONCLUSTERED ([jobId],[capturedAt])
);

-- CreateTable
CREATE TABLE [dbo].[SocialComment] (
    [id] NVARCHAR(36) NOT NULL,
    [jobId] NVARCHAR(36) NOT NULL,
    [externalCommentId] NVARCHAR(180) NOT NULL,
    [authorDisplayName] NVARCHAR(180),
    [body] NVARCHAR(max) NOT NULL,
    [publishedAt] DATETIME2,
    [capturedAt] DATETIME2 NOT NULL CONSTRAINT [SocialComment_capturedAt_df] DEFAULT SYSUTCDATETIME(),
    CONSTRAINT [SocialComment_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [SocialComment_jobId_externalCommentId_key] UNIQUE NONCLUSTERED ([jobId],[externalCommentId])
);

-- CreateTable
CREATE TABLE [dbo].[ContentTemplate] (
    [id] NVARCHAR(36) NOT NULL,
    [name] NVARCHAR(120) NOT NULL,
    [caption] NVARCHAR(max) NOT NULL,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [ContentTemplate_createdAt_df] DEFAULT SYSUTCDATETIME(),
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [ContentTemplate_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[Notification] (
    [id] NVARCHAR(36) NOT NULL,
    [userId] NVARCHAR(36) NOT NULL,
    [kind] NVARCHAR(64) NOT NULL,
    [message] NVARCHAR(500) NOT NULL,
    [readAt] DATETIME2,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Notification_createdAt_df] DEFAULT SYSUTCDATETIME(),
    CONSTRAINT [Notification_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[AuditEvent] (
    [id] NVARCHAR(36) NOT NULL,
    [actorId] NVARCHAR(36),
    [action] NVARCHAR(100) NOT NULL,
    [entityType] NVARCHAR(80) NOT NULL,
    [entityId] NVARCHAR(100),
    [detailsJson] NVARCHAR(max),
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [AuditEvent_createdAt_df] DEFAULT SYSUTCDATETIME(),
    CONSTRAINT [AuditEvent_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateIndex
CREATE NONCLUSTERED INDEX [RefreshSession_userId_expiresAt_idx] ON [dbo].[RefreshSession]([userId], [expiresAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [PostTarget_scheduledAt_idx] ON [dbo].[PostTarget]([scheduledAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [ApprovalDecision_revisionId_decidedAt_idx] ON [dbo].[ApprovalDecision]([revisionId], [decidedAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [PublicationJob_state_scheduledAt_idx] ON [dbo].[PublicationJob]([state], [scheduledAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Notification_userId_readAt_idx] ON [dbo].[Notification]([userId], [readAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [AuditEvent_entityType_entityId_createdAt_idx] ON [dbo].[AuditEvent]([entityType], [entityId], [createdAt]);

-- AddForeignKey
ALTER TABLE [dbo].[UserRole] ADD CONSTRAINT [UserRole_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [dbo].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[UserRole] ADD CONSTRAINT [UserRole_roleId_fkey] FOREIGN KEY ([roleId]) REFERENCES [dbo].[Role]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[RefreshSession] ADD CONSTRAINT [RefreshSession_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [dbo].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[SocialAccount] ADD CONSTRAINT [SocialAccount_platformId_fkey] FOREIGN KEY ([platformId]) REFERENCES [dbo].[SocialPlatform]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[MediaAsset] ADD CONSTRAINT [MediaAsset_uploadedById_fkey] FOREIGN KEY ([uploadedById]) REFERENCES [dbo].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PostRevision] ADD CONSTRAINT [PostRevision_postId_fkey] FOREIGN KEY ([postId]) REFERENCES [dbo].[Post]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PostRevision] ADD CONSTRAINT [PostRevision_authorId_fkey] FOREIGN KEY ([authorId]) REFERENCES [dbo].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[RevisionMedia] ADD CONSTRAINT [RevisionMedia_revisionId_fkey] FOREIGN KEY ([revisionId]) REFERENCES [dbo].[PostRevision]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[RevisionMedia] ADD CONSTRAINT [RevisionMedia_mediaId_fkey] FOREIGN KEY ([mediaId]) REFERENCES [dbo].[MediaAsset]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PostTarget] ADD CONSTRAINT [PostTarget_revisionId_fkey] FOREIGN KEY ([revisionId]) REFERENCES [dbo].[PostRevision]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PostTarget] ADD CONSTRAINT [PostTarget_platformId_fkey] FOREIGN KEY ([platformId]) REFERENCES [dbo].[SocialPlatform]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[ApprovalDecision] ADD CONSTRAINT [ApprovalDecision_revisionId_fkey] FOREIGN KEY ([revisionId]) REFERENCES [dbo].[PostRevision]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[ApprovalDecision] ADD CONSTRAINT [ApprovalDecision_reviewerId_fkey] FOREIGN KEY ([reviewerId]) REFERENCES [dbo].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PublicationJob] ADD CONSTRAINT [PublicationJob_targetId_revisionId_platformId_fkey] FOREIGN KEY ([targetId], [revisionId], [platformId]) REFERENCES [dbo].[PostTarget]([id],[revisionId],[platformId]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PublicationJob] ADD CONSTRAINT [PublicationJob_approvalId_revisionId_approvalDecision_fkey] FOREIGN KEY ([approvalId], [revisionId], [approvalDecision]) REFERENCES [dbo].[ApprovalDecision]([id],[revisionId],[decision]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PublicationJob] ADD CONSTRAINT [PublicationJob_accountId_platformId_fkey] FOREIGN KEY ([accountId], [platformId]) REFERENCES [dbo].[SocialAccount]([id],[platformId]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PublicationAttempt] ADD CONSTRAINT [PublicationAttempt_jobId_fkey] FOREIGN KEY ([jobId]) REFERENCES [dbo].[PublicationJob]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PostMetric] ADD CONSTRAINT [PostMetric_jobId_fkey] FOREIGN KEY ([jobId]) REFERENCES [dbo].[PublicationJob]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[SocialComment] ADD CONSTRAINT [SocialComment_jobId_fkey] FOREIGN KEY ([jobId]) REFERENCES [dbo].[PublicationJob]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Notification] ADD CONSTRAINT [Notification_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [dbo].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[AuditEvent] ADD CONSTRAINT [AuditEvent_actorId_fkey] FOREIGN KEY ([actorId]) REFERENCES [dbo].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- A job must reference an APPROVED decision for its exact revision.
-- Composite foreign keys above also constrain target, platform and account.
-- Later authorization/scheduler services must enforce reviewer identity, latest
-- approval validity and revocation; this migration alone cannot authorize publishing.
ALTER TABLE [dbo].[ApprovalDecision] ADD CONSTRAINT [CK_ApprovalDecision_decision] CHECK ([decision] IN ('APPROVED','REJECTED','CHANGES_REQUESTED'));
ALTER TABLE [dbo].[PublicationJob] ADD CONSTRAINT [CK_PublicationJob_approved] CHECK ([approvalDecision] = 'APPROVED');
ALTER TABLE [dbo].[PostRevision] ADD CONSTRAINT [CK_PostRevision_number] CHECK ([revisionNumber] > 0);
ALTER TABLE [dbo].[RevisionMedia] ADD CONSTRAINT [CK_RevisionMedia_position] CHECK ([position] >= 0);
ALTER TABLE [dbo].[MediaAsset] ADD CONSTRAINT [CK_MediaAsset_size] CHECK ([sizeBytes] >= 0);
ALTER TABLE [dbo].[PublicationAttempt] ADD CONSTRAINT [CK_PublicationAttempt_number] CHECK ([attemptNumber] > 0);
ALTER TABLE [dbo].[BrandSettings] ADD CONSTRAINT [CK_BrandSettings_json] CHECK ([settingsJson] IS NULL OR ISJSON([settingsJson])=1);
ALTER TABLE [dbo].[AuditEvent] ADD CONSTRAINT [CK_AuditEvent_json] CHECK ([detailsJson] IS NULL OR ISJSON([detailsJson])=1);

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH

