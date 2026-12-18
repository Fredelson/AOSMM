-- Execute only as verified Windows SQL administrator, after Prisma deploy.
-- Scope privileges to individual tables. No publication-job, schema, or audit modification permission.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
GRANT SELECT ON OBJECT::dbo.[Role] TO [aosmm_app];
GRANT SELECT, INSERT, UPDATE ON OBJECT::dbo.[User] TO [aosmm_app];
GRANT SELECT, INSERT ON OBJECT::dbo.[UserRole] TO [aosmm_app];
GRANT SELECT, INSERT, UPDATE ON OBJECT::dbo.[RefreshSession] TO [aosmm_app];
GRANT SELECT, INSERT ON OBJECT::dbo.[RotatedRefreshToken] TO [aosmm_app];
GRANT SELECT, INSERT ON OBJECT::dbo.[AuditEvent] TO [aosmm_app];
GRANT SELECT ON OBJECT::dbo.[Post] TO [aosmm_app];
GRANT SELECT ON OBJECT::dbo.[PostRevision] TO [aosmm_app];
GRANT SELECT ON OBJECT::dbo.[PostTarget] TO [aosmm_app];
GRANT SELECT ON OBJECT::dbo.[RevisionMedia] TO [aosmm_app];
GRANT SELECT ON OBJECT::dbo.[MediaAsset] TO [aosmm_app];
GRANT SELECT, INSERT ON OBJECT::dbo.[ApprovalDecision] TO [aosmm_app];
-- Explicit deny for high-impact writes, including any privileges inherited later.
DENY INSERT, UPDATE, DELETE ON OBJECT::dbo.[PublicationJob] TO [aosmm_app];
DENY UPDATE, DELETE ON OBJECT::dbo.[AuditEvent] TO [aosmm_app];
DENY UPDATE, DELETE ON OBJECT::dbo.[ApprovalDecision] TO [aosmm_app];
DENY UPDATE, DELETE ON OBJECT::dbo.[UserRole] TO [aosmm_app];
COMMIT TRANSACTION;
