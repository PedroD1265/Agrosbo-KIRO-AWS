import * as cdk from 'aws-cdk-lib';
import type { Construct } from 'constructs';
import { AgrosboNetwork } from './constructs/network.js';
import { AgrosboDatabase } from './constructs/database.js';
import { AgrosboFrontendBucket } from './constructs/frontend-bucket.js';
import { AgrosboObservability } from './constructs/observability.js';

/**
 * AGROSBO Baseline Stack (Spec 18).
 *
 * Creates: VPC, Aurora PostgreSQL Serverless v2, Secrets Manager,
 * private S3 frontend bucket, CloudWatch database log group.
 */
export class AgrosboBaselineStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // 1. Networking
    const network = new AgrosboNetwork(this, 'Network');

    // 2. Observability (log group must exist before Aurora log export)
    const observability = new AgrosboObservability(this, 'Observability');

    // 3. Database (depends on network + log group)
    new AgrosboDatabase(this, 'Database', {
      vpc: network.vpc,
      logGroup: observability.dbLogGroup,
    });

    // 4. Frontend bucket
    new AgrosboFrontendBucket(this, 'FrontendBucket');
  }
}
