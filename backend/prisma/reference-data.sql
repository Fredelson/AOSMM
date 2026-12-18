-- Run only after initial migration in the new AOSMM database. Reference rows only.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
INSERT INTO [dbo].[Role] ([id],[description]) VALUES (N'ADMINISTRATOR',N'AOSMM administrator'),(N'STAFF',N'Future staff access');
INSERT INTO [dbo].[SocialPlatform] ([id],[displayName],[manualOnly]) VALUES
(N'facebook',N'Facebook',0),(N'instagram',N'Instagram',0),(N'tiktok',N'TikTok',0),(N'threads',N'Threads',0),(N'x',N'X (Twitter)',1);
COMMIT TRANSACTION;
