-- The application may update the three pre-seeded account connection slots.
-- No credential creation/deletion, publishing access, or immutable identity change.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
GRANT SELECT ON OBJECT::dbo.[SocialConnection] TO [aosmm_app];
GRANT UPDATE ON OBJECT::dbo.[SocialConnection] ([externalAccountId],[displayName],[encryptedToken],[status],[version],[lastCheckedAt],[updatedAt]) TO [aosmm_app];
DENY INSERT, DELETE ON OBJECT::dbo.[SocialConnection] TO [aosmm_app];
DENY INSERT, UPDATE, DELETE ON OBJECT::dbo.[PublicationJob] TO [aosmm_app];
COMMIT TRANSACTION;
