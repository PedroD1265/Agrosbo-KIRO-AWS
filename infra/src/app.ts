#!/usr/bin/env node
/**
 * AGROSBO CDK App — Spec 18 infrastructure baseline.
 *
 * Stack: AgrosboBaselineStack
 * Region: us-east-1 (enforced at deploy time, not at synth time)
 *
 * This stack is environment-agnostic for local synthesis: no AWS account,
 * region, or AZ lookup is performed during `cdk synth`. The deployment
 * target (us-east-1) is specified at the authenticated deployment checkpoint.
 */
import * as cdk from 'aws-cdk-lib';
import { AgrosboBaselineStack } from './baseline-stack.js';
import { STACK_NAME } from './config.js';

const app = new cdk.App();

new AgrosboBaselineStack(app, STACK_NAME, {
  description:
    'AGROSBO Spec 18 — infrastructure baseline (VPC, Aurora SV2, S3, Secrets, CloudWatch)',
});

app.synth();
