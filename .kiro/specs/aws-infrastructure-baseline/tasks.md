# Tasks — aws-infrastructure-baseline (Spec 18)

## Execution model

Tasks execute sequentially by checkpoints. Each checkpoint requiring an AWS
write operation includes an explicit **HUMAN AUTHORIZATION** gate. No AWS
resource is created without prior human approval of the plan/diff.

---

## Checkpoint 4.1 — CDK project setup (local only)

### T01 — Update `infra/package.json` with CDK dependencies
- Add `aws-cdk-lib: "2.262.2"` to dependencies.
- Verify `constructs` peer range for `aws-cdk-lib 2.262.2` and add compatible
  version.
- Retain existing `aws-cdk: "2.1133.0"` CLI in devDependencies.
- Run `npm install` (authorized as part of CDK setup).
- Verify `package-lock.json` resolves without conflicts.
- Req: R1, R10.

### T02 — Create `cdk.json`
- CDK app entry pointing to compiled `dist/app.js`.
- Standard CDK context values.
- Req: R1.

### T03 — Create CDK app and stack skeleton
- `infra/src/app.ts`: CDK App instantiation with account/region from env.
- `infra/src/baseline-stack.ts`: Empty stack shell.
- `infra/src/config.ts`: Naming convention and configuration constants.
- `infra/src/index.ts`: Replace placeholder with re-export.
- Req: R1.

### T04 — Quality gates
- `npm run typecheck` — PASS.
- `npm run build` — PASS.
- `npm run lint` — PASS.
- `npm run format` — PASS.
- `npm run test` — PASS (existing tests unaffected).
- Req: R10.

**GATE: Checkpoint 4.1 — Human review of CDK skeleton before proceeding.**

---

## Checkpoint 4.2 — VPC and networking construct (local only)

### T05 — Implement VPC construct
- `infra/src/constructs/network.ts`
- 2 AZs, isolated subnets for database.
- `natGateways: 0` explicit.
- No VPC endpoints.
- Verify synthesized template does NOT contain NAT Gateway, EIP, or endpoint
  resources.
- Req: R2, R8.

### T06 — Quality gates
- `npm run typecheck` — PASS.
- `npm run build` — PASS.
- Req: R10.

---

## Checkpoint 4.3 — Database, secrets, and observability constructs (local only)

### T07 — Implement observability construct (log group)
- `infra/src/constructs/observability.ts`
- CloudWatch log group `/aws/rds/cluster/agrosbo-db-dev/postgresql`.
- Retention: 7 days.
- `RemovalPolicy.DESTROY`.
- Created as independent resource; Aurora cluster will depend on it.
- Req: R6.

### T08 — Implement database construct
- `infra/src/constructs/database.ts`
- Aurora PostgreSQL Serverless v2 with `VER_16_6`.
- CDK L2 properties:
  - `serverlessV2MinCapacity: 0`
  - `serverlessV2MaxCapacity: 2`
  - `serverlessV2AutoPauseDuration: Duration.minutes(5)`
- Data API enabled.
- DatabaseSecret for credentials; `RemovalPolicy.DESTROY`.
- Deletion policy DESTROY; no deletion protection.
- Backup retention 1 day.
- Security group: NO inbound rules.
- `cloudwatchLogsExports: ['postgresql']`.
- Cluster depends on CDK-owned log group (T07).
- Req: R3, R4, R6, R9.

### T09 — Quality gates
- `npm run typecheck` — PASS.
- `npm run build` — PASS.
- Req: R10.

---

## Checkpoint 4.4 — Frontend bucket construct (local only)

### T10 — Implement S3 frontend bucket construct
- `infra/src/constructs/frontend-bucket.ts`
- Private, block all public access.
- SSE-S3 encryption.
- No versioning.
- `RemovalPolicy.DESTROY` + `autoDeleteObjects: true`.
- Req: R5.

### T11 — Quality gates (full)
- `npm run format` — PASS.
- `npm run check:encoding` — PASS.
- `npm run lint` — PASS.
- `npm run typecheck` — PASS.
- `npm run test` — PASS.
- `npm run build` — PASS.
- Req: R10.

**GATE: Checkpoint 4.4 — Human review of all constructs before synth.**

---

## Checkpoint 4.5 — CDK synth (read-only AWS validation)

### T12 — Run `cdk synth`
- **HUMAN AUTHORIZATION REQUIRED** (synth may read AWS account info via STS).
- Verify synthesized template is valid CloudFormation.
- Inspect resource count and types.
- Confirm: no NAT Gateway, no VPC endpoint, no public IP resources.
- Report to human for review.
- Req: R1, R10, R12.

### T13 — Run `cdk diff`
- Shows planned changes against current state (empty = full creation).
- Report diff output to human.
- Req: R12.

### T14 — Pre-deploy engine verification
- Verify PG 16.6 availability in us-east-1 (authenticated check).
- If unavailable: STOP and select alternative with human approval.
- Req: R3.

**GATE: Checkpoint 4.5 — Human reviews synth/diff output and decides on deploy.**

---

## Checkpoint 4.6 — Bootstrap (if required)

### T15 — Determine if `cdk bootstrap` is needed
- Check if CDKToolkit stack exists in `us-east-1` for the target account.
- If not: document the bootstrap command and its resource impact.
- **HUMAN AUTHORIZATION REQUIRED** before executing bootstrap.
- Req: R12.

### T16 — Execute `cdk bootstrap` (if authorized)
- Only if T15 determines it is needed AND human authorizes.
- Document bootstrap resources created.
- Req: R12.

**GATE: Checkpoint 4.6 — Bootstrap confirmed (or confirmed unnecessary).**

---

## Checkpoint 4.7 — Deploy baseline stack

### T17 — Execute `cdk deploy AgrosboBaselineStack`
- **HUMAN AUTHORIZATION REQUIRED**.
- Human reviews the CloudFormation changeset before confirming.
- Document outputs: stack ARN, VPC ID, Aurora cluster ARN, cluster endpoint,
  S3 bucket name, secret ARN, log group name.
- Verify stack status: CREATE_COMPLETE.
- Req: R1, R2, R3, R4, R5, R6, R8, R9, R12.

### T18 — Verify deployed resources
- Aurora cluster status: available (or paused if idle timeout elapsed).
- Data API enabled on cluster.
- S3 bucket exists with correct access controls.
- Secret exists in Secrets Manager.
- CloudWatch log group exists with 7-day retention.
- Security group has zero inbound rules.
- Req: R3, R4, R5, R6, R9.

**GATE: Checkpoint 4.7 — Human confirms deployment successful.**

---

## Checkpoint 4.8 — Migration

### T19 — Verify Drizzle Data API compatibility
- Confirm `drizzle-kit 0.31.10` supports `driver: "aws-data-api"`.
- If NOT supported: STOP and report dependency change requirement.
- Req: R7.

### T20 — Configure dual-mode migration
- Modify `api/drizzle.config.ts` to detect environment:
  - LOCAL: `DATABASE_URL` → standard PostgreSQL driver.
  - AURORA: `RDS_CLUSTER_ARN` + `RDS_SECRET_ARN` + `DATABASE_NAME` →
    `driver: "aws-data-api"`.
- Verify local `npm run db:migrate` still works unchanged.
- Req: R7.

### T21 — Execute migration against Aurora
- **HUMAN AUTHORIZATION REQUIRED**.
- Set environment variables: `RDS_CLUSTER_ARN`, `RDS_SECRET_ARN`,
  `DATABASE_NAME`, `AWS_REGION`.
- Run `npm run db:migrate`.
- Verify: all migrations applied without errors.
- Verify: Drizzle migration journal state correct.
- Verify: application tables exist (spot-check via Data API query).
- Req: R7, R12.

### T22 — Verify migration idempotency
- Re-run `npm run db:migrate`.
- Confirm no errors and no duplicate operations.
- Req: R7.

**GATE: Checkpoint 4.8 — Human confirms migration successful.**

---

## Checkpoint 4.9 — Validation and evidence

### T23 — Data API connectivity validation
- Execute a query via Data API (e.g., `SELECT current_database()`,
  `SELECT table_name FROM information_schema.tables WHERE table_schema='public'`).
- Confirm Data API responds correctly with schema data.
- Req: R3, R7.

### T24 — Schema verification
- List tables via Data API.
- Compare against expected schema from local migrations.
- Document evidence.
- Req: R7.

### T25 — Collect deployment evidence
- Stack outputs (ARNs, IDs, names).
- CloudFormation template resource summary.
- Resource status.
- Migration log output.
- Aurora metrics availability confirmation.
- Req: R8.

**GATE: Checkpoint 4.9 — Human reviews evidence.**

---

## Checkpoint 4.10 — Quality gates and closeout

### T26 — Final quality gates
- `npm run format` — PASS.
- `npm run check:encoding` — PASS.
- `npm run lint` — PASS.
- `npm run typecheck` — PASS.
- `npm run test` — PASS.
- `npm run build` — PASS.
- `git diff --check` — PASS.
- Req: R10.

### T27 — Document cleanup procedure
- Document exact `cdk destroy` command.
- Document zero-residual verification steps (per Design §11).
- Note: actual cleanup timing is human decision (may keep stack for Spec 19).
- Req: R8.

### T28 — Handoff
- Produce structured handoff per template.
- Confirm: no unauthorized commits, pushes, PRs, merges, or deploys.
- Req: R12.

**GATE: Checkpoint 4.10 — Spec 18 closed. Human decides whether to keep stack
for Spec 19 or destroy.**

---

## Parallelization

- T01–T04 (CDK setup) are sequential prerequisites.
- T05–T10 (constructs) can be implemented in parallel after T04.
- T11 gates deployment readiness.
- T12–T18 (synth/deploy) are strictly sequential with human gates.
- T19–T20 (migration config) can be developed in parallel with T05–T10.
- T21–T24 require deployed infrastructure.

## Implementation allowlist

| File | Action |
|------|--------|
| `infra/package.json` | Modify (add aws-cdk-lib, constructs) |
| `infra/cdk.json` | Create |
| `infra/src/app.ts` | Create |
| `infra/src/baseline-stack.ts` | Create |
| `infra/src/config.ts` | Create |
| `infra/src/constructs/network.ts` | Create |
| `infra/src/constructs/database.ts` | Create |
| `infra/src/constructs/frontend-bucket.ts` | Create |
| `infra/src/constructs/observability.ts` | Create |
| `infra/src/index.ts` | Modify (replace placeholder) |
| `api/drizzle.config.ts` | Modify (dual local/Data API config) |
| `package-lock.json` | Modified (npm install side effect) |

Files NOT in the allowlist unless implementation proves necessity:
- Root `package.json` scripts.
- `api/package.json`.
- Custom migration scripts.

If any file outside this list requires modification, STOP and report.

## Out of scope (NOT to be executed in this Spec)

- Lambda, API Gateway, CloudFront, Cognito.
- S3 attachments bucket.
- Application code changes (`api/src/`, `web/src/`, `shared/`).
- Schema changes or new migrations.
- Migration SQL file modifications.
- DNS, WAF, custom domains.
- VPC endpoints, NAT Gateways.
- Application/Lambda log groups.
- Production hardening (Spec 30).
- Drizzle version upgrades (unless proven necessary; then STOP).
- git commit/push/PR without explicit human authorization.
