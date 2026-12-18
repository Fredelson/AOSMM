-- Live rollback-only fixture on the fresh, owned AOSMM database.
-- No API, media, credentials, real user, or social account is created.
IF DB_NAME() <> N'AOSMM' THROW 51000, 'Wrong fixture database.', 1;
SET XACT_ABORT OFF;
BEGIN TRY
    BEGIN TRANSACTION;
    INSERT INTO dbo.[User] (id,email,displayName,passwordHash,enabled,updatedAt)
        VALUES(N'fixture-user',N'step17-fixture@invalid.example',N'Rollback-only fixture',N'INVALID-NOT-A-PASSWORD-HASH',0,SYSUTCDATETIME());
    INSERT INTO dbo.[Post] (id,updatedAt) VALUES(N'fixture-post',SYSUTCDATETIME());
    INSERT INTO dbo.[PostRevision] (id,postId,authorId,revisionNumber,title,contentType,caption)
        VALUES(N'fixture-r1',N'fixture-post',N'fixture-user',1,N'Test',N'POST',N'Fixture'),
              (N'fixture-r2',N'fixture-post',N'fixture-user',2,N'Test revision',N'POST',N'Fixture');
    INSERT INTO dbo.[PostTarget] (id,revisionId,platformId)
        VALUES(N'fixture-target',N'fixture-r1',N'facebook');
    INSERT INTO dbo.[SocialAccount] (id,platformId,externalAccountId,displayName)
        VALUES(N'fixture-account',N'facebook',N'not-a-real-account',N'Fixture');
    INSERT INTO dbo.[ApprovalDecision] (id,revisionId,reviewerId,decision)
        VALUES(N'fixture-approved',N'fixture-r1',N'fixture-user',N'APPROVED'),
              (N'fixture-rejected',N'fixture-r1',N'fixture-user',N'REJECTED'),
              (N'fixture-other-revision',N'fixture-r2',N'fixture-user',N'APPROVED');

    -- Positive relational test only. No worker exists, and this transaction is rolled back.
    INSERT INTO dbo.[PublicationJob] (id,targetId,revisionId,platformId,accountId,approvalId,idempotencyKey,scheduledAt)
        VALUES(N'fixture-job',N'fixture-target',N'fixture-r1',N'facebook',N'fixture-account',N'fixture-approved',N'fixture-key',SYSUTCDATETIME());
    BEGIN TRY
        INSERT INTO dbo.[PublicationJob] (id,targetId,revisionId,platformId,accountId,approvalId,approvalDecision,idempotencyKey,scheduledAt)
            VALUES(N'fixture-rejected-job',N'fixture-target',N'fixture-r1',N'facebook',N'fixture-account',N'fixture-rejected',N'REJECTED',N'fixture-key-2',SYSUTCDATETIME());
        THROW 51001,'Rejected approval was not blocked.',1;
    END TRY
    BEGIN CATCH
        IF ERROR_NUMBER() <> 547 THROW;
    END CATCH;
    BEGIN TRY
        INSERT INTO dbo.[PublicationJob] (id,targetId,revisionId,platformId,accountId,approvalId,idempotencyKey,scheduledAt)
            VALUES(N'fixture-mismatch-job',N'fixture-target',N'fixture-r1',N'facebook',N'fixture-account',N'fixture-other-revision',N'fixture-key-3',SYSUTCDATETIME());
        THROW 51002,'Different-revision approval was not blocked.',1;
    END TRY
    BEGIN CATCH
        IF ERROR_NUMBER() <> 547 THROW;
    END CATCH;
    ROLLBACK TRANSACTION;
    IF EXISTS(SELECT 1 FROM dbo.[User] WHERE id=N'fixture-user') THROW 51003,'Fixture rollback failed.',1;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
