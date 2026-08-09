import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import type { Construct } from 'constructs';
import { APP_PREFIX, ENV_NAME } from '../config.js';

/**
 * VPC for the AGROSBO baseline (Spec 18).
 *
 * - 2 AZs (minimum for Aurora multi-AZ).
 * - Isolated subnets only (database layer, no internet access).
 * - natGateways: 0 explicitly (no paid NAT resources).
 * - No VPC interface endpoints (Data API accessed from outside VPC).
 */
export class AgrosboNetwork extends cdk.Resource {
  public readonly vpc: ec2.IVpc;

  constructor(scope: Construct, id: string) {
    super(scope, id);

    this.vpc = new ec2.Vpc(this, 'Vpc', {
      vpcName: `${APP_PREFIX}-vpc-${ENV_NAME}`,
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [
        {
          name: 'isolated-db',
          subnetType: ec2.SubnetType.PRIVATE_ISOLATED,
          cidrMask: 24,
        },
      ],
    });
  }
}
