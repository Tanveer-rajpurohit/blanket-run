# 03 · AWS architecture (heavy on purpose)

## Live on AWS (deployed 2026-12-20)

Account region **ap-south-1 (Mumbai)**. Deployed with CDK from `infra/` (stacks `BlanketRunData`, `BlanketRunAuth`, `BlanketRunApi`) and Amplify Hosting from the `main` branch.

| Service | What it does in Blanket Run |
|---|---|
| **Amplify Hosting** | Builds and serves the Next.js web app (server rendering on Amplify compute, CloudFront in front). Rebuilds on every push to `main`. Standard build machine. |
| **Cognito** | User pool with email sign-in. Donors, drivers and places sign up themselves; the `coordinator` group is the Blanket Run team, created by hand only. A PreSignUp Lambda refuses any role a person may not pick. ID tokens last 12 hours. |
| **API Gateway (HTTP API)** | The front door at `/api/*`. A Cognito JWT authorizer guards every write; five public GET routes serve the map and boards. CORS for the web app. |
| **Lambda** | `ApiFunction`: one router for every endpoint, the same code the local server runs (Node 22, ARM, 512 MB). `SweeperFunction`: releases claims whose lease ran out. `PreSignUpFunction`: checks the role at sign-up. |
| **DynamoDB** | One on-demand table, four GSIs, TTL, point-in-time backup and Streams. The atomic claim is a `TransactWriteItems` with conditions, so two drivers can never take the same items. |
| **S3** | Private bucket for place photos. Browsers upload and view with presigned links; public access is blocked and HTTPS is enforced. |
| **EventBridge** | A schedule that runs the sweeper every minute. |
| **CloudWatch Logs** | Every Lambda's logs, kept for one week. |
| **IAM** | One role per Lambda, scoped to the table, and to `orgs/*` in the photo bucket for the API only. |
| **CloudFormation (CDK)** | The whole backend as code: `pnpm --filter infra deploy` builds it, `pnpm --filter infra destroy` removes it. |

Not deployed, although planned in the table below: Bedrock, the WebSocket API and stream fan-out (the map refreshes every 15 seconds instead), SNS, SES, Step Functions (the EventBridge sweeper does the lease job), Amazon Location (the map uses OpenFreeMap tiles, no key, no per-tile bill), CloudWatch dashboards and alarms, X-Ray, WAF and Secrets Manager. DynamoDB Streams are switched on but nothing reads them yet.

Cost for the judging week: [11-aws-costs.md](11-aws-costs.md).

## Original plan

Region: **ap-south-1 (Mumbai)**, closest to our users. `[verify]` Before building each piece, confirm the service and model exist in ap-south-1 in the console. Fall back to us-east-1 for any single service that is missing (Bedrock model, Location).

## Diagram

```
Browser (Next.js, Amplify Hosting + CloudFront)
   |  \__ WebSocket ___________________________________
   |                                                    \
   v                                                     v
Cognito (auth) --JWT--> API Gateway HTTP API       API Gateway WebSocket
                              |                          ^
                              v                          | push
                       Lambda "api" (router)     |
                        |        |        |          Lambda "fanout"
          S3 presign <--+        |        +--> Bedrock        ^
                                 v                           |
                      DynamoDB single table  --Streams--> EventBridge Pipes
                       (TransactWriteItems)                  |      |
                                 ^                           v      v
              TTL / Step Functions lease timer      Lambda "matcher"  SNS --> SES / SMS
                                                            |
                                                  Amazon Location (distance, map)
CloudWatch (dashboard, alarms, metrics)   X-Ray   WAF   Secrets Manager / SSM
IaC: AWS CDK (TypeScript)   Deploy: cdk deploy (CLI) + Amplify Hosting builds the web app
```

## Services and the job each one does

| # | Service | Job (real, demoable) | Tier |
|---|---|---|---|
| 1 | **Amplify Hosting** | Hosts the Next.js app, public live URL, branch deploys. | Must |
| 2 | **CloudFront** (via Amplify) | CDN for the UI and photos. | Must |
| 3 | **Cognito** | User pool + groups (`volunteer`, `shelter`, `point`, `coordinator`). Hosted UI skipped; custom form calls Cognito. | Must |
| 4 | **API Gateway (HTTP API)** | JWT-authorized REST front door, throttling, CORS. | Must |
| 5 | **Lambda** (Node.js) | One `api` function runs one `handle(request, path)` router, the same code the local server uses. Small functions: `matcher`, `fanout`, `leaseSweeper`, `intake`. | Must |
| 6 | **DynamoDB** | Single table, `TransactWriteItems` + `ConditionExpression` for atomic claim, GSIs for board queries, TTL for lease expiry. | Must |
| 7 | **DynamoDB Streams** | Every change becomes an event. Source for live push, audit log and notifications. | Must |
| 8 | **S3** | Private bucket for donation photos, presigned or API-mediated. | Must |
| 9 | **Amazon Bedrock** | (a) Vision: count blankets and jackets in a pile photo. (b) Text: parse WhatsApp-style need messages into structured JSON. Use a model that is on-demand in the region. | Must |
| 10 | **API Gateway WebSocket** | Live board push. Connection ids in DynamoDB. | Must |
| 11 | **EventBridge Pipes** (or Lambda stream trigger) | Stream -> filter -> target, so wiring is visible in the console. | Should |
| 12 | **SNS** | Fan-out for alerts (claim taken, need changed, lease expiring). | Should |
| 13 | **SES** | Email notifications. | Should |
| 14 | **Step Functions** | Per-claim lease workflow: wait N minutes -> check state -> release or remind. Nice visual in the console. | Should |
| 15 | **Amazon Location Service** | Geocode shelters and points, route distance for ranking, map tiles in the UI. | Should |
| 16 | **CloudWatch** | Dashboard (claims/min, conflicts rejected, lease expiries), alarms, structured logs, custom metric `ClaimConflict`. | Should |
| 17 | **X-Ray / tracing** | Trace of one claim from API to stream to push. | Stretch |
| 18 | **WAF** | Rate rules on the API. | Stretch |
| 19 | **Secrets Manager / SSM Parameter Store** | Config and keys, no `.env` in Lambda. | Should |
| 20 | **IAM** (least privilege roles) | Per-function roles; shown in the writeup. | Must |
| 21 | **CDK** (CloudFormation) | Entire stack as code, one `cdk deploy`. Judges can reproduce it. | Must |
| 22 | **Amazon Q Developer / Kiro** | Only if actually used; disclose it. | Optional |

**Rule:** if we cannot get a service doing real work by Dec 20, we drop it from the writeup and the video. We do not claim it.

## The atomic claim (the hard part)

One `TransactWriteItems` call, 3 or 4 items, all-or-nothing:

1. **Update** `STOCK#point` item: `SET qty = qty - :n, rev = rev + 1` with `ConditionExpression: qty >= :n`.
2. **Update** `NEED#shelter` item: `SET open = open - :n, rev = rev + 1` with `ConditionExpression: open >= :n AND #status = :open AND rev = :seenRev`.
3. **Put** `CLAIM#id` item with `attribute_not_exists(PK)`, `leaseExpiresAt`, `idempotencyKey`.
4. **Put** `IDEMP#key` item with `attribute_not_exists(PK)` (a repeat returns the stored result).

On `TransactionCanceledException`, read `CancellationReasons` and map to a friendly message: `STOCK_TOO_LOW`, `NEED_CHANGED`, `ALREADY_CLAIMED`. Never retry blindly.

Release / expire / cancel is the mirror transaction (add back, only if claim is still in a releasable state, so it happens exactly once).

Proof for the demo: `scripts/prove-atomic` fires 20 concurrent claims at the last 5 blankets. Expected: exactly 1 success per 5 units, 0 negative stock, results printed and shown in CloudWatch.

## Live updates

DynamoDB Streams -> Lambda `fanout` -> `PostToConnection` on the WebSocket API for every open board connection (filtered by region/shelter). Client falls back to 3-second polling if the socket drops. Optimistic UI is allowed, but the server result always wins.

## Notifications

Stream event `CLAIM_NEEDS_REVIEW`, `CLAIM_EXPIRING`, `CLAIM_EXPIRED` -> SNS topic -> subscriptions: SES email (default), in-app notification item. SMS only if the account is out of the SNS SMS sandbox, otherwise skip.

## Security basics (cheap, worth saying in the writeup)

- Private S3 bucket, Block Public Access on, access only via the API role.
- Cognito groups drive authorization in Lambda (a shelter cannot claim, a volunteer cannot edit needs).
- API Gateway throttling plus per-user rate limit item in DynamoDB.
- Bedrock calls only from Lambda. Never expose a key to the browser.
- One IAM role per Lambda, resource-scoped.

## Cost and credit awareness

Everything is pay-per-request or free tier except Bedrock and Location. Cap Bedrock use: 10 analyses per user per hour (DynamoDB counters). Tear down with `cdk destroy` after judging.
