# Design — aws-infrastructure-baseline (Spec 18)

## 1. Objetivo

Implement the minimum AWS infrastructure baseline for AGROSBO's cloud
deployment path: VPC, Aurora PostgreSQL Serverless v2 (with auto-pause and Data
API), private S3 frontend bucket, Secrets Manager, and CDK-owned CloudWatch log
group for database observability. Managed by CDK.

## 2. Stack CDK

A single stack `AgrosboBaselineStack` under `infra/src/`.

### File structure

```
infra/
├── cdk.json                    # CDK app entry
├── package.json                # CDK dependencies
├── tsconfig.json               # (existing)
└── src/
    ├── app.ts                  # CDK App + stack instantiation
    ├── baseline-stack.ts       # Stack: composes constructs
    ├── constructs/
    │   ├── network.ts          # VPC + subnets
    │   ├── database.ts         # Aurora cluster + secret + SG
    │   ├── frontend-bucket.ts  # S3 private bucket
    │   └── observability.ts    # CDK-owned log group
    ├── config.ts               # Environment config (region, naming)
    └── index.ts                # Re-export (replaces placeholder)
```

### CDK dependencies

| Package | Version | Location |
|---------|---------|----------|
| `aws-cdk-lib` | `2.262.2` | `infra/package.json` dependencies |
| `constructs` | Compatible v10 per peer range | `infra/package.json` dependencies |
| `aws-cdk` (CLI) | `2.1133.0` (existing, retained) | `infra/package.json` devDependencies |

The CDK Toolkit CLI (2.1133.0) and Construct Library (2.262.2) use different
version sequences. Compatibility is maintained through the cloud assembly
protocol version. During T01, verify `constructs` peer range before install and
let `package-lock.json` pin the resolved graph.

## 3. Region

**us-east-1** — the validated AGROSBO AWS region. Spec 17 spikes and M2
microvalidation confirmed service availability. Compatible with Aurora
PostgreSQL 16.6 + Data API + Serverless v2 + auto-pause.

## 4. VPC and networking

### Design decisions

| Decision | Rationale |
|----------|-----------|
| 2 AZs | Minimum for Aurora multi-AZ writer placement |
| Isolated subnets only | Aurora does not require internet access |
| `natGateways: 0` explicit | Safety: prevents CDK default NAT creation |
| NO NAT Gateway | No component in Spec 18 requires outbound internet |
| NO VPC interface endpoints | Data API accessed from outside VPC over HTTPS |
| Aurora not publicly accessible | Security requirement |

### Subnets

| Type | Purpose | AZs | Internet |
|------|---------|-----|----------|
| ISOLATED | Aurora database | 2 | No |

No private-with-egress subnets are created. Spec 19 will add them if the
Lambda deployment topology requires VPC-attached functions. Spec 19 will also
reevaluate VPC endpoints only if its actual application topology requires
private service endpoints.

## 5. Aurora PostgreSQL Serverless v2

### Engine version

**`AuroraPostgresEngineVersion.VER_16_6`** — pinned development baseline.

Verification evidence:
- Aurora SV2 supports PG 16.1+ in us-east-1 (M2 microvalidation).
- Data API supports PG 16.1+ in us-east-1 (M2 microvalidation).
- Auto-pause (MinCapacity 0) requires PG >= 16.3.
- PG 16.6 satisfies all three requirements.
- CDK 2.262.2 exposes `VER_16_6` in `AuroraPostgresEngineVersion`.

Before authorized deployment: verify PG 16.6 availability in us-east-1 via
authenticated API or console. If unavailable, STOP and select another PG 16
minor with human approval.

### Auto-pause

Aurora Serverless v2 supports auto-pause with MinCapacity = 0 for compatible
engine versions (PG >= 16.3). Configuration via CDK L2:

```typescript
serverlessV2MinCapacity: 0,
serverlessV2MaxCapacity: 2,
serverlessV2AutoPauseDuration: Duration.minutes(5),
```

When paused:
- Instance-capacity (ACU) billing is zero.
- Storage, backup, and I/O charges continue (minimal for empty/small DB).
- Resume latency: typically 10–30 seconds on first connection.
- Data API requests trigger automatic resume of a paused writer.
- Clients must tolerate resume latency and use retry behavior when appropriate.
- Maintenance windows or user activity can resume the instance.

### Configuration

| Parameter | Value | Rationale |
|-----------|-------|-----------|
| Engine | Aurora PostgreSQL 16.6 | Pinned dev baseline; satisfies SV2 + Data API + auto-pause |
| Serverless v2 | Yes | ADR 001; scale-to-zero when idle |
| Min ACU | 0 | Auto-pause; zero capacity cost at idle |
| Max ACU | 2 | Cost-conscious initial development bound suitable for migration and light Spec 18 validation; subject to later production sizing |
| Auto-pause timeout | 300 seconds (5 minutes) | Minimum allowed; pauses fast for cost control; resume latency acceptable for dev |
| Data API | Enabled | ADR 001, ADR 007; required for Lambda and migration |
| Database name | `agrosbo` | Application default |
| Port | 5432 | Standard (though not accessed via TCP in Spec 18) |
| Deletion policy | DESTROY | Hackathon; no durable data |
| Deletion protection | false | Allow teardown |
| Backup retention | 1 day | Aurora minimum |
| Storage encryption | Default KMS (aws/rds) | R9 |
| Publicly accessible | false | Cluster in ISOLATED subnets |
| Security group | No inbound rules | Data API does not traverse TCP/5432; least privilege |
| Log export | `['postgresql']` | References CDK-owned log group |

### Security group rationale

Data API is an AWS-managed HTTPS service endpoint. It does not route through
the Aurora cluster's TCP port or security group. No TCP PostgreSQL consumer
exists in Spec 18. Therefore the security group has zero explicit inbound rules.
Spec 19 will add rules if Lambda or another consumer needs direct TCP access.

## 6. Secrets Manager

| Resource | Purpose |
|----------|---------|
| Aurora DatabaseSecret | Master username/password (CDK-managed) |

CDK's `DatabaseSecret` creates and manages credentials. Aurora references the
secret ARN. The migration command and future application code use the secret
ARN for Data API authentication.

No rotation for hackathon scope. `RemovalPolicy.DESTROY` — CloudFormation
deletes the secret using `ForceDeleteWithoutRecovery` behavior, meaning the
secret is immediately and permanently deleted on stack destruction.

## 7. S3 bucket (private frontend)

| Parameter | Value |
|-----------|-------|
| Purpose | Private origin for frontend build (CloudFront/OAC in Spec 19) |
| Public access | Blocked (all four block settings) |
| Versioning | Disabled (build artifacts are replaceable) |
| Encryption | S3-managed (SSE-S3) |
| Removal policy | DESTROY |
| Auto-delete objects | true |

`autoDeleteObjects: true` introduces a CDK custom-resource provider (Lambda)
that empties the bucket before CloudFormation deletes it. This provider is
removed with the stack during destroy.

**Not created in this Spec**: Attachments bucket (Spec 20 scope per delivery
roadmap). There is a minor inconsistency between `aws-service-plan.md` (which
lists both S3 buckets under "CDK infra baseline") and the delivery roadmap
(which assigns attachments to Spec 20). This Spec follows the delivery roadmap.

## 8. CloudWatch (database observability)

### CDK-owned log group

Create explicitly via CDK construct:

```
/aws/rds/cluster/agrosbo-db-dev/postgresql
```

- Retention: 7 days.
- `RemovalPolicy.DESTROY`.
- Created BEFORE Aurora cluster log export is activated.
- Aurora cluster depends on this log group so RDS uses the existing CDK-managed
  group instead of auto-creating an unmanaged one.

This avoids:
- Unmanaged RDS-created residual log groups after destroy.
- `LogRetention` custom-resource Lambda.
- Indefinite default retention.

### What Spec 18 does NOT create

- Application log groups (Spec 19, created with Lambda).
- API Gateway access logs (Spec 19).
- Custom metrics or dashboards (Spec 30).

### Standard metrics

Aurora CloudWatch metrics (ACUUtilization, DatabaseConnections, etc.) are
available automatically at no additional charge. No custom configuration needed.

## 9. Migration path

### Strategy: Dual-mode Drizzle Kit configuration

The repository has:
- `npm run db:migrate` → `drizzle-kit migrate`
- `api/drizzle.config.ts` (existing configuration)
- `drizzle-orm 0.45.2`, `drizzle-kit 0.31.10`
- `@aws-sdk/client-rds-data ^3.600.0`
- SQL migrations under `api/migrations/` with `meta/_journal.json`

Drizzle Kit supports `driver: "aws-data-api"` for Aurora PostgreSQL with Data
API credentials. The canonical `npm run db:migrate` command can be made to work
against both local PostgreSQL and Aurora Data API by configuring
`api/drizzle.config.ts` to detect the execution mode:

**LOCAL mode** (existing behavior):
- Environment: `DATABASE_URL` set.
- Drizzle uses standard PostgreSQL TCP driver.

**AURORA mode** (Spec 18 addition):
- Environment: `RDS_CLUSTER_ARN`, `RDS_SECRET_ARN`, `DATABASE_NAME`, `AWS_REGION`.
- Drizzle uses `driver: "aws-data-api"` with Data API credentials.

The same `api/migrations/` directory and journal semantics apply in both modes.
Drizzle handles `--> statement-breakpoint` splitting natively.

### Connectivity

Data API is accessed at `rds-data.us-east-1.amazonaws.com` over HTTPS.
Migration runs from developer's local machine or CI with AWS credentials.
No VPC access, NAT, bastion, or Lambda runner required.

### IAM requirements for migration

- `rds-data:ExecuteStatement`
- `rds-data:BatchExecuteStatement`
- `rds-data:BeginTransaction`
- `rds-data:CommitTransaction`
- `rds-data:RollbackTransaction`
- `secretsmanager:GetSecretValue` (scoped to Aurora secret)

### Drizzle version compatibility

Implementation must first verify that `drizzle-kit 0.31.10` supports
`driver: "aws-data-api"`. If it does not, STOP and report the required
dependency change for human review. Do NOT upgrade Drizzle automatically.

### Verification

After migration:
- Query Drizzle migration state table via Data API.
- Query `information_schema.tables` to verify expected tables exist.
- Re-run `npm run db:migrate` to confirm idempotent no-op behavior.

## 10. Cost model

### Aurora auto-paused (no active connections after 5-minute timeout)

While Aurora is successfully auto-paused, Aurora instance-capacity cost is zero.
Persistent and usage-dependent charges can still include Aurora storage/I/O,
Secrets Manager, S3, and CloudWatch Logs. The design avoids NAT Gateways,
interface endpoints, provisioned always-on database capacity, and other
unnecessary paid baseline resources.

| Resource | Behavior while paused |
|----------|----------------------|
| Aurora instance capacity | $0.00 (zero ACU) |
| Aurora storage | Usage-dependent ($0.10/GB-month); near-zero for empty schema |
| Aurora I/O | $0.00 (no activity) |
| Secrets Manager | $0.40/month (fixed per-secret) |
| S3 (frontend) | Usage-dependent; near-zero for empty/small bucket |
| CloudWatch logs | Usage-dependent; near-zero when idle |
| VPC / subnets / SG | $0.00 |
| CDK custom resources | $0.00 (Lambda invoked only during deploy/destroy) |

### Aurora active

| Scenario | Cost |
|----------|------|
| 0.5 ACU for 1 hour | $0.06 |
| 2 ACU (max) for 1 hour | $0.24 |
| Data API requests | $0.35/million (negligible at dev scale) |

### Cost controls

1. Auto-pause (MinCapacity 0): zero capacity cost at idle.
2. MaxCapacity 2: bounds burst cost.
3. No NAT/VPC endpoints: avoids $47+/month of unnecessary networking.
4. `RemovalPolicy.DESTROY` on all resources: `cdk destroy` eliminates all
   charges.
5. Teardown recommended when not actively developing/testing.

### Why us-east-1

Selected because it is the validated AGROSBO AWS region with confirmed service
availability (Spec 17 spikes, M2 microvalidation). Not selected merely as "the
cheapest."

## 11. Cleanup and rollback

### Full teardown

```bash
cdk destroy AgrosboBaselineStack --force
```

Removes: VPC, subnets, security groups, Aurora cluster (+ data), secret
(immediate permanent deletion), S3 bucket (emptied then deleted), CloudWatch
log group, CDK custom-resource providers.

### Zero Spec 18 residual resources (definition)

After authorized `cdk destroy`, verify:
1. No Spec 18 CloudFormation application stack.
2. No Aurora cluster/writer instance.
3. No Spec 18 database secret in Secrets Manager.
4. No frontend S3 bucket.
5. No Spec 18 VPC/subnets/route tables/security group.
6. No CDK-managed Aurora PostgreSQL CloudWatch log group.
7. No Spec 18 custom-resource Lambda/provider left behind.

The account-level CDK bootstrap stack/resources are NOT counted as Spec 18
application residues.

### Rollback during deployment

CloudFormation rolls back automatically on failure. If rollback fails: manual
cleanup using resource identifiers from the failed stack events.

## 12. Relationship to existing code

| Existing code | Relevance to Spec 18 |
|---------------|---------------------|
| `api/src/db.ts` (Data API path) | Will use Aurora + secret (connected in Spec 19) |
| `api/migrations/*.sql` | Applied to Aurora via Drizzle Data API migration |
| `api/migrations/meta/_journal.json` | Migration ordering and journal metadata |
| `api/drizzle.config.ts` | Modified for dual local/Data API config |
| `@aws-sdk/client-rds-data` in `api/` | Used by Drizzle Data API driver |
| `drizzle-orm` / `drizzle-kit` | Migration execution; verify Data API support |
| `infra/src/index.ts` (placeholder) | Replaced by CDK app re-export |
| `infra/package.json` | Updated with CDK lib dependencies |

## 13. Noted inconsistency

`docs/architecture/aws-service-plan.md` lists both S3 buckets (frontend and
attachments) under "CDK infra baseline". The delivery roadmap assigns
attachments to Spec 20. This Spec follows the delivery roadmap. The
inconsistency is noted but not resolved here.

## 14. What this Spec does NOT create

- Lambda functions (Spec 19)
- API Gateway (Spec 19)
- CloudFront / OAC distribution (Spec 19)
- S3 attachments bucket (Spec 20)
- Cognito User Pool (Spec 20)
- Application/Lambda log groups (Spec 19)
- IAM roles for application runtime (Spec 19)
- VPC endpoints (Spec 19 reevaluates)
- NAT Gateways (not planned)
- Custom domain / Route 53 (future)
- WAF (Spec 30, only if justified)
