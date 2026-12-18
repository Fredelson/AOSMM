// Only provisioning sets AOSMM_MIGRATION_URL. The runtime account cannot migrate.
import { defineConfig } from 'prisma/config';
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.AOSMM_MIGRATION_URL }
});
