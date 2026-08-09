import * as cdk from 'aws-cdk-lib';
import * as s3 from 'aws-cdk-lib/aws-s3';
import type { Construct } from 'constructs';

/**
 * Private S3 bucket for the frontend build (Spec 18).
 *
 * Future CloudFront/OAC integration is Spec 19 scope.
 *
 * - All public access blocked.
 * - SSE-S3 encryption.
 * - No versioning (build artifacts are replaceable).
 * - RemovalPolicy DESTROY + autoDeleteObjects for hackathon teardown.
 * - autoDeleteObjects adds a CDK custom-resource provider Lambda that
 *   empties the bucket before CloudFormation deletes it.
 */
export class AgrosboFrontendBucket extends cdk.Resource {
  public readonly bucket: s3.IBucket;

  constructor(scope: Construct, id: string) {
    super(scope, id);

    this.bucket = new s3.Bucket(this, 'Bucket', {
      bucketName: cdk.PhysicalName.GENERATE_IF_NEEDED,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      versioned: false,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });
  }
}
