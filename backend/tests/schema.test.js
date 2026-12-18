/** Offline assertions for the generated SQL contract; live migration runs on Windows. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const migration=readFileSync(new URL('../prisma/migrations/20261218_000001_initial/migration.sql',import.meta.url),'utf8');
const seed=readFileSync(new URL('../prisma/reference-data.sql',import.meta.url),'utf8');
test('initial migration has twenty domain tables and no destructive SQL',()=>{
    assert.equal((migration.match(/CREATE TABLE /g)||[]).length,20);
    assert.doesNotMatch(migration,/DROP (?:TABLE|DATABASE)|ON DELETE CASCADE|DEFAULT CURRENT_TIMESTAMP/i);
    assert.ok(migration.includes('DEFAULT SYSUTCDATETIME()'));
});
test('publication job must point to approved decision of its own revision and compatible platform',()=>{
    assert.ok(migration.includes('FOREIGN KEY ([approvalId], [revisionId], [approvalDecision]) REFERENCES [dbo].[ApprovalDecision]([id],[revisionId],[decision])'));
    assert.ok(migration.includes("CHECK ([approvalDecision] = 'APPROVED')"));
    assert.ok(migration.includes('FOREIGN KEY ([targetId], [revisionId], [platformId])'));
    assert.ok(migration.includes('FOREIGN KEY ([accountId], [platformId])'));
});
test('seed creates reference roles and platforms, not user accounts or fake analytics',()=>{
    assert.equal((seed.match(/INSERT INTO/g)||[]).length,2);
    assert.ok(seed.includes('[dbo].[Role]'));
    assert.ok(seed.includes('[dbo].[SocialPlatform]'));
    assert.ok(seed.includes("N'x',N'X (Twitter)',1"));
});

test('SQL Server schema and Prisma 7.10.1 migration engine use the correct respective provider identifiers',()=>{
    const schema=readFileSync(new URL('../prisma/schema.prisma',import.meta.url),'utf8');
    const lock=readFileSync(new URL('../prisma/migrations/migration_lock.toml',import.meta.url),'utf8');
    assert.match(schema,/datasource db\s*\{\s*provider\s*=\s*"sqlserver"/);
    assert.match(lock,/^provider\s*=\s*"mssql"$/m);
});

test('Step 18 migration is additive; runtime cannot alter audit, approval or publication records',()=>{
    const migration2=readFileSync(new URL('../prisma/migrations/20261218_000002_authentication/migration.sql',import.meta.url),'utf8');
    const grants=readFileSync(new URL('../prisma/step18-permissions.sql',import.meta.url),'utf8');
    assert.doesNotMatch(migration2,/DROP (?:TABLE|DATABASE|COLUMN)|TRUNCATE TABLE|DELETE FROM|UPDATE \[dbo\]/i);
    assert.match(migration2,/CREATE TABLE \[dbo\].\[RotatedRefreshToken\]/);
    assert.match(grants,/DENY INSERT, UPDATE, DELETE ON OBJECT::dbo.\[PublicationJob\]/);
    assert.match(grants,/DENY UPDATE, DELETE ON OBJECT::dbo.\[AuditEvent\]/);
    assert.match(grants,/DENY UPDATE, DELETE ON OBJECT::dbo.\[ApprovalDecision\]/);
    assert.doesNotMatch(grants,/GRANT .* ON OBJECT::dbo.\[PublicationJob\]/i);
});
