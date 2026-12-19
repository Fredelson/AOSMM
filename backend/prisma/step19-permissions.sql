-- Extend only the restricted Step 18 app principal.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
GRANT SELECT, INSERT, UPDATE ON OBJECT::dbo.[MediaAsset] TO [aosmm_app];
GRANT SELECT, INSERT, UPDATE ON OBJECT::dbo.[Post] TO [aosmm_app];
GRANT SELECT, INSERT ON OBJECT::dbo.[PostRevision] TO [aosmm_app];
GRANT SELECT, INSERT ON OBJECT::dbo.[RevisionMedia] TO [aosmm_app];
GRANT SELECT, INSERT ON OBJECT::dbo.[PostTarget] TO [aosmm_app];
-- Revisions/targets/decisions are immutable. Archival uses flags only.
DENY DELETE ON OBJECT::dbo.[MediaAsset] TO [aosmm_app];
DENY DELETE ON OBJECT::dbo.[Post] TO [aosmm_app];
DENY UPDATE, DELETE ON OBJECT::dbo.[PostRevision] TO [aosmm_app];
DENY UPDATE, DELETE ON OBJECT::dbo.[RevisionMedia] TO [aosmm_app];
DENY UPDATE, DELETE ON OBJECT::dbo.[PostTarget] TO [aosmm_app];
DENY INSERT, UPDATE, DELETE ON OBJECT::dbo.[PublicationJob] TO [aosmm_app];
COMMIT TRANSACTION;
