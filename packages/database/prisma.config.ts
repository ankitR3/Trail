import { config } from 'dotenv';
import { resolve } from 'node:path';

// Load the single root .env (two levels up from packages/database)
config({ path: resolve(import.meta.dirname, '../../.env') });
import { defineConfig as ormConfig, postgres18, postgresDriver } from '@prisma/orm-postgres/config';
import { definePrismaConfig } from 'prisma/config';

export default definePrismaConfig({
  orm: ormConfig({
    contract: {
      path: "./src/prisma/contract.prisma",
      requiredCapabilities: [...postgres18, ...postgresDriver],
    },
    db: {
      connection: process.env['DATABASE_URL']!,
    },
  }),
});
