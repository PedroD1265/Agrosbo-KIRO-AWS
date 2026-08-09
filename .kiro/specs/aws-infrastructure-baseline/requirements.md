# Requirements — aws-infrastructure-baseline (Spec 18)

## 1. Introducción

Spec 18 defines the minimum AWS infrastructure baseline for AGROSBO to operate
in the cloud. Scope: VPC, Aurora PostgreSQL Serverless v2 (with Data API and
auto-pause), private S3 frontend bucket, Secrets Manager, and CDK-owned
database-oriented CloudWatch log group. All managed via AWS CDK.

Spec 19 (`aws-core-deployment`) will build on this baseline for Lambda, API
Gateway, CloudFront/OAC, and Cognito. Spec 20 adds the S3 attachments bucket
and Cognito provider. Those scopes are NOT included here.

## 2. Criterios de entrada

- Spec 17 (critical-cloud-spikes) cerrada con evidencia.
- Microvalidación Aurora (M2) documenta compatibilidad regional y engine versions.
- pre-Spec18 Lovable cleanup merged.
- Quality gates verdes en main.

## 3. Criterios de salida

- Stack CDK sintetizable y desplegable sin errores.
- Aurora accesible vía Data API desde una invocación autorizada.
- Secreto de base de datos en Secrets Manager funcional.
- `npm run db:migrate` ejecutable contra Aurora vía Data API exitosamente.
- Schema verificable post-migración.
- CDK-owned Aurora CloudWatch log group created with 7-day retention.
- Private S3 frontend bucket created.
- Evidencia documentada de cada validación.
- Cleanup verificable si el stack se destruye (zero Spec 18 residual resources).

## 4. Requisitos

### R1 — CDK reproducible

1. THE SYSTEM SHALL define all infrastructure as AWS CDK constructs in
   TypeScript under `infra/src/`.
2. THE SYSTEM SHALL produce a synthesizable CloudFormation template via
   `cdk synth` without external state or manual AWS console configuration.
3. THE SYSTEM SHALL use a single CDK stack for the baseline (named
   `AgrosboBaselineStack` or equivalent agreed name).
4. THE SYSTEM SHALL use `aws-cdk-lib 2.262.2` and a compatible `constructs`
   v10 dependency. The existing CDK CLI (`aws-cdk 2.1133.0`) is retained.

### R2 — VPC y networking

1. THE SYSTEM SHALL create a VPC with at least 2 availability zones for Aurora
   high-availability requirements.
2. THE SYSTEM SHALL create isolated subnets (no internet access) for the
   database layer.
3. THE SYSTEM SHALL explicitly set `natGateways: 0`.
4. THE SYSTEM SHALL NOT create NAT Gateways.
5. THE SYSTEM SHALL NOT create VPC interface endpoints in this Spec.
6. THE SYSTEM SHALL NOT expose any resource to the public internet.

### R3 — Aurora PostgreSQL Serverless v2

1. THE SYSTEM SHALL create an Aurora PostgreSQL Serverless v2 cluster.
2. THE SYSTEM SHALL use engine version `AuroraPostgresEngineVersion.VER_16_6`
   as the development baseline.
3. THE SYSTEM SHALL configure via CDK L2 properties:
   - `serverlessV2MinCapacity: 0`
   - `serverlessV2MaxCapacity: 2`
   - `serverlessV2AutoPauseDuration: Duration.minutes(5)`
4. THE SYSTEM SHALL enable RDS Data API on the cluster.
5. THE SYSTEM SHALL configure the cluster to use the Secrets Manager secret
   created by R4 for authentication.
6. THE SYSTEM SHALL set deletion policy to DESTROY for hackathon scope.
7. THE SYSTEM SHALL NOT enable deletion protection for the hackathon stack.
8. THE SYSTEM SHALL configure backup retention to 1 day (minimum for Aurora).
9. THE SYSTEM SHALL encrypt storage at rest (default KMS).
10. THE SYSTEM SHALL configure a security group with ZERO explicit inbound
    rules (Data API does not traverse TCP/5432).
11. THE SYSTEM SHALL enable `cloudwatchLogsExports: ['postgresql']` and
    reference the CDK-owned log group (R6).
12. BEFORE authorized deployment, THE SYSTEM SHALL verify that PG 16.6
    remains available in `us-east-1`. If unavailable, STOP and select another
    supported PG 16 minor explicitly with human approval.

### R4 — Secrets Manager

1. THE SYSTEM SHALL create a Secrets Manager secret for the Aurora master
   credentials (managed by RDS/CDK DatabaseSecret pattern).
2. THE SYSTEM SHALL NOT hardcode credentials anywhere in the codebase.
3. THE SYSTEM SHALL configure the secret with `RemovalPolicy.DESTROY`.

### R5 — S3 bucket (private frontend)

1. THE SYSTEM SHALL create a private S3 bucket for the frontend build
   artifacts (future CloudFront/OAC origin in Spec 19).
2. THE SYSTEM SHALL block all public access on the bucket.
3. THE SYSTEM SHALL set `RemovalPolicy.DESTROY` and `autoDeleteObjects: true`
   for hackathon scope.
4. THE SYSTEM SHALL encrypt with S3-managed keys (SSE-S3).
5. THE SYSTEM SHALL NOT enable versioning (build artifacts are replaceable).
6. THE SYSTEM SHALL NOT create an attachments bucket (deferred to Spec 20).

### R6 — CloudWatch (database observability)

1. THE SYSTEM SHALL create a CloudWatch log group
   `/aws/rds/cluster/{cluster-name}/postgresql` explicitly via CDK BEFORE
   enabling Aurora log export, so Aurora uses the CDK-managed group.
2. THE SYSTEM SHALL configure the log group with 7-day retention and
   `RemovalPolicy.DESTROY`.
3. THE SYSTEM SHALL NOT create application-level or Lambda log groups.
4. THE SYSTEM SHALL NOT use a `LogRetention` custom-resource Lambda.

### R7 — Database migration path

1. THE SYSTEM SHALL execute existing Drizzle migrations (`api/migrations/`)
   against Aurora via Data API using the canonical `npm run db:migrate`.
2. THE SYSTEM SHALL configure Drizzle Kit to support a Data API execution mode
   via `api/drizzle.config.ts` (dual local/Data API).
3. THE SYSTEM SHALL NOT require TCP connectivity, NAT, or bastion for
   migration execution.
4. THE SYSTEM SHALL NOT modify existing migration SQL files.
5. THE SYSTEM SHALL verify migration success by checking applied migration
   state and schema tables post-execution.
6. THE SYSTEM SHALL NOT write a custom SQL parser or statement splitter.
7. IF the currently installed Drizzle versions (drizzle-orm 0.45.2,
   drizzle-kit 0.31.10) do not support `driver: "aws-data-api"`, THEN
   STOP and report the required dependency change for human review.

### R8 — Cost control

1. THE SYSTEM SHALL NOT include NAT Gateways, VPC endpoints, RDS Proxy, or
   other high-cost services.
2. THE SYSTEM SHALL configure Aurora auto-pause (MinCapacity 0) so that
   instance-capacity charges are zero when idle.
3. THE SYSTEM SHALL allow complete teardown with `cdk destroy` producing zero
   Spec 18 residual resources.
4. THE SYSTEM SHALL NOT create resources that persist after stack destruction.

### R9 — Security

1. THE SYSTEM SHALL use least-privilege IAM where applicable.
2. THE SYSTEM SHALL NOT expose Aurora to the public internet.
3. THE SYSTEM SHALL encrypt Aurora storage at rest (default KMS).
4. THE SYSTEM SHALL encrypt the S3 bucket at rest (S3-managed keys).
5. THE SYSTEM SHALL NOT commit secrets, credentials, or account IDs.
6. THE SYSTEM SHALL configure Aurora security group with no inbound rules.

### R10 — Quality gates

1. WHEN quality gates are executed, THE SYSTEM SHALL pass typecheck, lint,
   format, and build including `infra/`.
2. THE SYSTEM SHALL pass `cdk synth` without errors before any deploy
   authorization.

### R11 — No scope expansion

1. THE SYSTEM SHALL NOT include Lambda, API Gateway, CloudFront/OAC, Cognito,
   Bedrock, Transcribe, Polly, SES, or WAF in this Spec.
2. THE SYSTEM SHALL NOT create an S3 attachments bucket (Spec 20).
3. THE SYSTEM SHALL NOT modify application domain code (`api/src/`, `web/src/`,
   `shared/`).
4. THE SYSTEM SHALL NOT modify database schema or migration SQL files.

### R12 — Human authorization checkpoints

1. THE SYSTEM SHALL NOT execute `cdk bootstrap`, `cdk deploy`, or `cdk destroy`
   without explicit human authorization immediately preceding the action.
2. THE SYSTEM SHALL NOT execute `db:migrate` against Aurora without explicit
   human authorization.
3. THE SYSTEM SHALL produce a diff/plan output for human review before any AWS
   write operation.
