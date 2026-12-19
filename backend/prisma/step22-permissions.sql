-- One ledger row per approved QueuePlan, no deletion or target retargeting.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
GRANT SELECT, INSERT ON OBJECT::dbo.[PublicationDispatch] TO [aosmm_app];
GRANT UPDATE ON OBJECT::dbo.[PublicationDispatch] ([actorId],[accountId],[connectionVersion],[state],[version],[reason],[externalPostId],[updatedAt]) TO [aosmm_app];
DENY DELETE ON OBJECT::dbo.[PublicationDispatch] TO [aosmm_app];
DENY INSERT, UPDATE, DELETE ON OBJECT::dbo.[PublicationJob] TO [aosmm_app];
COMMIT TRANSACTION;
