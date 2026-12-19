-- Runtime can never remove a delivery record or change its original event.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
GRANT SELECT ON OBJECT::dbo.[AutomationControl] TO [aosmm_app];
GRANT UPDATE ON OBJECT::dbo.[AutomationControl] ([enabled],[version],[actorId],[encryptedKey],[enabledAt],[approvalAlerts],[publishingAlerts],[analyticsAlerts],[updatedAt]) TO [aosmm_app];
DENY INSERT, DELETE ON OBJECT::dbo.[AutomationControl] TO [aosmm_app];
GRANT SELECT, INSERT ON OBJECT::dbo.[AutomationJob] TO [aosmm_app];
GRANT UPDATE ON OBJECT::dbo.[AutomationJob] ([state],[attempts],[reason],[updatedAt]) TO [aosmm_app];
DENY DELETE ON OBJECT::dbo.[AutomationJob] TO [aosmm_app];
DENY INSERT, UPDATE, DELETE ON OBJECT::dbo.[PublicationJob] TO [aosmm_app];
COMMIT TRANSACTION;
