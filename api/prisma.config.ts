import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  // `prisma generate` runs during builds, where the database may not be reachable yet.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
