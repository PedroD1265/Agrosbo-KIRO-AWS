import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as logs from 'aws-cdk-lib/aws-logs';
import type { Construct } from 'constructs';
import { DB_CLUSTER_ID, DB_NAME, DB_SECRET_NAME } from '../config.js';

export interface AgrsoboDbProps {
  vpc: ec2.IVpc;
  logGroup: logs.ILogGroup;
}

/**
 * Aurora PostgreSQL Serverless v2 cluster (Spec 18).
 *
 * - Engine: PostgreSQL 16.6 (satisfies Data API + SV2 + auto-pause).
 * - MinCapacity 0 / MaxCapacity 2 / auto-pause 5 minutes.
 * - Data API enabled.
 * - Security group: zero inbound rules (Data API does not traverse TCP).
 * - CloudWatch log export: postgresql (references CDK-owned log group).
 * - Deletion policy: DESTROY (hackathon development stack).
 */
export class AgrosboDatabase extends cdk.Resource {
  public readonly cluster: rds.DatabaseCluster;

  constructor(scope: Construct, id: string, props: AgrsoboDbProps) {
    super(scope, id);

    // Security group with NO inbound rules — Data API access path only.
    const sg = new ec2.SecurityGroup(this, 'AuroraSG', {
      vpc: props.vpc,
      description: 'Aurora SG - no inbound rules (Spec 18 uses Data API only)',
      allowAllOutbound: false,
    });

    this.cluster = new rds.DatabaseCluster(this, 'Cluster', {
      clusterIdentifier: DB_CLUSTER_ID,
      engine: rds.DatabaseClusterEngine.auroraPostgres({
        version: rds.AuroraPostgresEngineVersion.VER_16_6,
      }),
      defaultDatabaseName: DB_NAME,
      credentials: rds.Credentials.fromGeneratedSecret('agrosbo_admin', {
        secretName: DB_SECRET_NAME,
      }),

      // Serverless v2 configuration with auto-pause
      serverlessV2MinCapacity: 0,
      serverlessV2MaxCapacity: 2,
      serverlessV2AutoPauseDuration: cdk.Duration.minutes(5),

      writer: rds.ClusterInstance.serverlessV2('writer', {
        publiclyAccessible: false,
      }),

      vpc: props.vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      securityGroups: [sg],

      // Data API
      enableDataApi: true,

      // CloudWatch log export (log group already exists)
      cloudwatchLogsExports: ['postgresql'],
      cloudwatchLogsRetention: undefined, // Managed by our explicit log group

      // Development lifecycle
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      deletionProtection: false,
      backup: { retention: cdk.Duration.days(1) },

      // Storage encryption (default KMS)
      storageEncrypted: true,
    });

    // Ensure cluster waits for the CDK-owned log group to exist.
    // ILogGroup extends IResource which extends IDependable.
    this.cluster.node.addDependency(props.logGroup);
  }
}
