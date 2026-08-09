import { defineConfig } from 'drizzle-kit';

/**
 * Drizzle Kit configuration for AGROSBO.
 * Schema source: shared/schema.ts (the canonical Drizzle + Zod definitions).
 * Migrations output: api/migrations/ (SQL files, versioned).
 *
 * Supports two execution modes:
 *
 * LOCAL (default):
 *   Uses DATABASE_URL for standard PostgreSQL TCP connection.
 *   npx drizzle-kit migrate
 *
 * AURORA (Spec 18+):
 *   Uses AWS Data API with RDS_CLUSTER_ARN, RDS_SECRET_ARN, DATABASE_NAME.
 *   Connects over HTTPS — no VPC, NAT, or bastion required.
 *   npx drizzle-kit migrate  (same command, different env)
 *
 * Environment detection:
 *   If RDS_CLUSTER_ARN is set → uses Data API driver.
 *   Otherwise → uses standard PostgreSQL driver.
 */

const isAuroraMode =
  !!process.env['RDS_CLUSTER_ARN'] &&
  !!process.env['RDS_SECRET_ARN'] &&
  !!process.env['DATABASE_NAME'];

export default defineConfig(
  isAuroraMode
    ? {
        schema: '../shared/schema.ts',
        out: './migrations',
        dialect: 'postgresql',
        driver: 'aws-data-api',
        dbCredentials: {
          database: process.env['DATABASE_NAME']!,
          secretArn: process.env['RDS_SECRET_ARN']!,
          resourceArn: process.env['RDS_CLUSTER_ARN']!,
        },
      }
    : {
        schema: '../shared/schema.ts',
        out: './migrations',
        dialect: 'postgresql',
        dbCredentials: {
          url: process.env.DATABASE_URL || 'postgres://agrosbo:agrosbo@localhost:5432/agrosbo',
        },
      },
);
