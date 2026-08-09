/**
 * Spec 18 infrastructure configuration constants.
 * Region and naming conventions for the AGROSBO baseline stack.
 */

/** AWS region validated in Spec 17 M2 microvalidation. */
export const REGION = 'us-east-1';

/** Environment identifier for resource naming. */
export const ENV_NAME = 'dev';

/** Application prefix for resource naming. */
export const APP_PREFIX = 'agrosbo';

/** Stack name. */
export const STACK_NAME = 'AgrosboBaselineStack';

/** Aurora cluster identifier. */
export const DB_CLUSTER_ID = `${APP_PREFIX}-db-${ENV_NAME}`;

/** Default database name. */
export const DB_NAME = 'agrosbo';

/** Secret name for Aurora credentials. */
export const DB_SECRET_NAME = `${APP_PREFIX}/rds-credentials`;

/** CloudWatch log group for Aurora PostgreSQL logs. */
export const DB_LOG_GROUP_NAME = `/aws/rds/cluster/${DB_CLUSTER_ID}/postgresql`;
