-- Historical data is append-only; only the singleton control can change.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
GRANT SELECT, INSERT ON OBJECT::dbo.[AnalyticsPostSnapshot] TO [aosmm_app];
GRANT SELECT, INSERT ON OBJECT::dbo.[AnalyticsAccountSnapshot] TO [aosmm_app];
DENY UPDATE, DELETE ON OBJECT::dbo.[AnalyticsPostSnapshot] TO [aosmm_app];
DENY UPDATE, DELETE ON OBJECT::dbo.[AnalyticsAccountSnapshot] TO [aosmm_app];
GRANT SELECT ON OBJECT::dbo.[AnalyticsControl] TO [aosmm_app];
GRANT UPDATE ON OBJECT::dbo.[AnalyticsControl] ([enabled],[version],[actorId],[cursor],[runId],[leaseUntil],[nextRunAt],[lastRunAt],[lastResult],[updatedAt]) TO [aosmm_app];
DENY INSERT, DELETE ON OBJECT::dbo.[AnalyticsControl] TO [aosmm_app];
DENY INSERT, UPDATE, DELETE ON OBJECT::dbo.[PublicationJob] TO [aosmm_app];
COMMIT TRANSACTION;
