-- Least privilege: immutable approval/target identity, mutable local queue state.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
GRANT SELECT, INSERT ON OBJECT::dbo.[QueuePlan] TO [aosmm_app];
GRANT UPDATE ON OBJECT::dbo.[QueuePlan] ([state],[reason],[updatedAt]) TO [aosmm_app];
DENY DELETE ON OBJECT::dbo.[QueuePlan] TO [aosmm_app];
GRANT SELECT ON OBJECT::dbo.[QueueControl] TO [aosmm_app];
GRANT UPDATE ON OBJECT::dbo.[QueueControl] ([paused],[version],[scanCursor],[lastTickAt],[updatedAt]) TO [aosmm_app];
DENY INSERT, DELETE ON OBJECT::dbo.[QueueControl] TO [aosmm_app];
-- Explicitly preserve the existing external publishing prohibition.
DENY INSERT, UPDATE, DELETE ON OBJECT::dbo.[PublicationJob] TO [aosmm_app];
COMMIT TRANSACTION;
