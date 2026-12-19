-- The runtime can read and update the pre-created singleton, never insert/delete.
GRANT SELECT ON OBJECT::dbo.[AiControl] TO [aosmm_app];
GRANT UPDATE ON OBJECT::dbo.[AiControl] ([enabled],[model],[version],[actorId],[updatedAt]) TO [aosmm_app];
DENY INSERT, DELETE ON OBJECT::dbo.[AiControl] TO [aosmm_app];
DENY UPDATE ON OBJECT::dbo.[AiControl] ([id]) TO [aosmm_app];
