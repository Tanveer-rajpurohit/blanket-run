# 08 · Backend guide

`apps/backend` is a small TypeScript service. The same router runs locally (Node HTTP server) and in AWS (Lambda behind API Gateway HTTP API).

## Layout

| Path | Role |
|---|---|
| `src/board/service.ts` | All business logic on DynamoDB: claim, pickup, deliver, release, acknowledge, sweep, need edit/cancel, stock, board, suggestions |
| `src/db/transact.ts` | `TransactWriteItems` helper: retries transient conflicts, surfaces real condition failures as `TxCancelled` |
| `src/http/router.ts` | Routes, zod validation, error mapping, CORS |
| `src/http/server.ts`, `src/local.ts` | Local Node server (`pnpm dev`) |
| `src/lambda.ts` | `handler` (API Gateway v2) and `sweeper` (EventBridge schedule) |
| `src/auth/identity.ts` | Who is calling: Cognito claims verified by API Gateway (`AUTH_MODE=cognito`), or the Demo header for local runs (`demo`) |
| `src/auth/membership.ts` | Ties an account to the one place it registered or claimed |
| `src/photos/service.ts` | Place photos on S3: signed upload links, the check that a file arrived, signed view links |
| `src/auth/presignup.ts` | Cognito trigger that refuses any role except donor, volunteer or org |
| `scripts/` | `local-db`, `seed`, `prove-atomic`, DynamoDB Local runner |
| `tests/board.test.mjs` | 19 tests incl. 20-way races, idempotency, lease expiry, need edits |

## Local DynamoDB (no Docker needed)

Needs Java 21. One-time download into the gitignored `.tools` folder:

```sh
mkdir -p .tools/dynamodb-local && cd .tools/dynamodb-local
curl -sSfLO https://d1ni2b6xgvw0s0.cloudfront.net/v2.x/dynamodb_local_latest.zip && unzip dynamodb_local_latest.zip
```

Tests start their own in-memory instance on a free port, so nothing else is needed to run `pnpm --filter backend test`.

## API tests (`tests/api/`)

HTTP-level tests for offers, pickups, threads, needs, claims and auth. They start the real router on a free port and talk to DynamoDB Local. They do not read table keys, so they survive storage changes.

Local run, with the dev DynamoDB container (never the prod compose file):

```sh
docker compose up -d dynamodb s3
DYNAMODB_TEST_ENDPOINT=http://127.0.0.1:8000 S3_ENDPOINT=http://127.0.0.1:9090 pnpm test:api
```

Without `DYNAMODB_TEST_ENDPOINT` the harness falls back to the jar in `.tools/dynamodb-local` (Java 21). Each run uses its own table and deletes it afterwards. CI runs the same command in the `api-tests` job against a `dynamodb-local` service container.

The whole suite must stay green. A real Cognito token round trip is verified by hand after deploy.

## API (all under `/api`)

Auth in demo mode: header `Authorization: Demo <role>:<id>[:<placeId>]`, for example `Demo volunteer:riya`, `Demo shelter:s1:seva`, `Demo point:p1:hauz-khas`, `Demo coordinator:admin`.

| Method and path | Who | Does |
|---|---|---|
| `GET /health` | anyone | liveness |
| `GET /board` | anyone | points with stock, open needs, summary counters |
| `GET /needs/:id/suggestions` | anyone | nearest points that can fill the need |
| `POST /places` | coordinator | add a collection point or shelter |
| `POST /stock` | place (own, verified), coordinator | add or remove stock, never below zero |
| `POST /needs` | shelter (own, verified), coordinator | post a need; a second post for the same item adds to the open one |
| `POST /needs/:id/close` | shelter (own), coordinator | stop asking for more; claimed runs still arrive |
| `PATCH /needs/:id` | shelter (own), coordinator | change total or deadline, or `{cancel:true}`; flags active claims `NEEDS_REVIEW` |
| `GET /session` | signed in | who the caller is: id, name, role, and the place they run |
| `GET /orgs/:id` | its member, coordinator | a place's full details, with contact, review note and photo |
| `POST /orgs/:id/photo/upload-url` | its member, coordinator | `{contentType, size}` gives a short-lived S3 upload link. JPEG, PNG or WebP, up to 5 MB |
| `POST /orgs/:id/photo` | its member, coordinator | `{key}` attaches the uploaded photo, after checking it is in the bucket |
| `POST /claims` | volunteer | atomic claim `{needId, pointId, qty, idempotencyKey, needVer?}` |
| `GET /claims`, `GET /claims/:id` | volunteer, shelter, coordinator | my claims; one claim with its audit events |
| `GET /claims?shelterId=` | shelter (own), coordinator | runs on the way and delivered today (India time), with door codes |
| `POST /claims/:id/pickup` | owner | `CLAIMED -> PICKED_UP` |
| `POST /claims/:id/deliver` | owner | `{code}` from the shelter, `PICKED_UP -> DELIVERED` |
| `POST /claims/:id/release` | owner | give it back; stock and need restored once |
| `POST /claims/:id/ack` | owner | keep a claim after the shelter changed the need |
| `POST /admin/sweep` | coordinator | release expired claims now (also runs every minute in AWS) |

Errors look like `{ error: { code, message, fields? } }`. Claim conflicts use `STOCK_TOO_LOW`, `ALREADY_CLAIMED`, `NEED_CHANGED` so the UI can show the "next best match" state.

The delivery code is only returned to the shelter and coordinators, never to the volunteer.

## Team accounts

Nobody can sign up as the Blanket Run team. On AWS, someone with account access makes the user and adds them to the `coordinator` group:

```sh
POOL=<UserPoolId from the deploy output>
aws cognito-idp admin-create-user --user-pool-id $POOL --username <email> \
  --user-attributes Name=email,Value=<email> Name=email_verified,Value=true Name=name,Value="<name>" --message-action SUPPRESS
aws cognito-idp admin-set-user-password --user-pool-id $POOL --username <email> --password '<password>' --permanent
aws cognito-idp admin-add-user-to-group --user-pool-id $POOL --username <email> --group-name coordinator
```

Locally, `Authorization: Demo coordinator:admin` is the team, and the login page's "Blanket Run team" choice uses it.

## Deploy

Needs AWS credentials for ap-south-1 (`aws configure` or SSO), then once per account `pnpm --filter infra exec cdk bootstrap`, then `pnpm --filter infra deploy`. The output prints `ApiUrl`, `UserPoolId` and `UserPoolClientId`. The deployed API accepts only Cognito ID tokens, so `prove-atomic`, which signs in with the Demo header, runs against a local API only. To fill a new deployed table with the demo data, create the place accounts in Cognito first, then run `AWS_PROFILE=<profile> TABLE_NAME=BlanketRunTable OWNERS='{"seva":"<cognito sub>"}' pnpm --filter backend seed:aws`; it seeds only an empty table, and each place in `OWNERS` is owned by that account. Tear down with `pnpm --filter infra destroy`.
