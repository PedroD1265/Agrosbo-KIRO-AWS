import * as cdk from 'aws-cdk-lib';
import * as logs from 'aws-cdk-lib/aws-logs';
import type { Construct } from 'constructs';
import { DB_LOG_GROUP_NAME } from '../config.js';

/**
 * CDK-owned CloudWatch log group for Aurora PostgreSQL logs (Spec 18).
 *
 * Created explicitly BEFORE Aurora cluster so RDS uses this managed group
 * instead of auto-creating an unmanaged one. Avoids residual log groups
 * after stack destruction.
 *
 * - Retention: 7 days.
 * - RemovalPolicy: DESTROY.
 * - No LogRetention custom-resource Lambda needed.
 */
export class AgrosboObservability extends cdk.Resource {
  public readonly dbLogGroup: logs.ILogGroup;

  constructor(scope: Construct, id: string) {
    super(scope, id);

    this.dbLogGroup = new logs.LogGroup(this, 'AuroraPostgresqlLog', {
      logGroupName: DB_LOG_GROUP_NAME,
      retention: logs.RetentionDays.ONE_WEEK,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });
  }
}
