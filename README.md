# Blanket Run

A live volunteer board that gets every donated blanket and jacket to the shelter that needs it tonight, with no double claims.

Built for **Winter Hacks 2026** (WeMakeDevs x AWS Builder Center), Dec 17-20, 2026.

> Status: the web app, the API and the AWS stack (CDK) are built and tested locally, from sign-up to delivery. Next: deploy to AWS. See [docs/07-build-plan.md](docs/07-build-plan.md).

## Docs

| File | What it covers |
|---|---|
| [docs/01-problem-and-rules.md](docs/01-problem-and-rules.md) | The brief, rules, non-goals, lesson from last time |
| [docs/02-product-spec.md](docs/02-product-spec.md) | Roles, flows, differentiators, domain rules |
| [docs/03-aws-architecture.md](docs/03-aws-architecture.md) | Every AWS service, its job, the atomic claim |
| [docs/04-ui-design.md](docs/04-ui-design.md) | Visual direction, screens, motion, mobile |
| [docs/05-data-model.md](docs/05-data-model.md) | DynamoDB table, GSIs, invariants |
| [docs/06-demo-and-submission.md](docs/06-demo-and-submission.md) | Video script, writeup outline, checklist |
| [docs/07-build-plan.md](docs/07-build-plan.md) | Stages, split, risks |
| [docs/08-backend.md](docs/08-backend.md) | Backend layout, API, local DB, deploy |
| [docs/11-aws-costs.md](docs/11-aws-costs.md) | What each AWS service costs for the judging week, and how it stays near zero |

## Run it

Node 24+ and pnpm 12.6.0.

```sh
pnpm install
pnpm dev                       # web on http://localhost:3001 (demo data, no backend needed)
pnpm check-types && pnpm lint && pnpm build
pnpm --filter infra synth      # CDK synth, no AWS account needed
```

Backend (needs Java 21; DynamoDB Local is downloaded once into `.tools/dynamodb-local`, see `docs/08-backend.md`):

```sh
pnpm --filter backend test            # service tests, starts its own DynamoDB Local
pnpm --filter backend db:local        # terminal 1: DynamoDB Local on :8000 + table
cp apps/backend/.env.example apps/backend/.env
pnpm --filter backend seed            # demo points, shelters, needs
pnpm --filter backend dev             # terminal 2: API on :3002
pnpm --filter backend prove-atomic    # terminal 3: 20 concurrent claims, checks no oversell
```

The whole product, web on the real API (needs Docker):

```sh
docker compose up --build             # web :3001, API :3002, DynamoDB Local :8000, S3Mock :9090
```

On this local setup any email and a password of 8+ characters logs in, as the role picked on the login page. The part before the `@` is the account, so the same email always comes back to the same data. These have data to show:

| Role | Email | Sees |
|---|---|---|
| Shelter or drop point | `owner-seva@example.org` | Seva Night Shelter's page |
| Shelter or drop point | `owner-hauz-khas@example.org` | Hauz Khas Donation Hub, a drop point with stock |
| Driver | `asha@example.org` | deliveries to take |
| Donor | `meera@example.org` | places to give to |
| Blanket Run team | `team@example.org` | places waiting for review |

Any seeded place signs in as `owner-<place id>`, for example `owner-noida-62`. The API seeds only an empty table. If your DynamoDB volume already holds an older table, the place owners above won't exist: start on a fresh table with `TABLE_NAME=BlanketRunDemo docker compose up --build`.

Browser tests start their own web app and API:

```sh
docker compose up -d dynamodb s3
pnpm exec playwright install chromium   # once
pnpm test:e2e                           # 9 flows, each at phone and desktop size
```

## Layout

- `apps/web`: Next.js 16 + Tailwind 4 (UI kit, night/amber theme tokens)
- `apps/backend`: DynamoDB service, HTTP router, local server, Lambda handlers, tests
- `packages/domain`: shared types (needs, stock, claims)
- `packages/*-config`: shared TypeScript, ESLint, Tailwind config
- `infra`: AWS CDK (DynamoDB + Streams, S3 photo bucket, Cognito user pool, HTTP API + JWT authorizer + Lambda + lease sweeper)
- `docs`: planning docs

## AWS stack

Built in `infra/` with AWS CDK: Cognito (user pool, app client, `coordinator` group, PreSignUp Lambda), API Gateway HTTP API with a Cognito JWT authorizer, Lambda (API and a lease sweeper on EventBridge), DynamoDB (single table, four GSIs, Streams), S3 (private place-photo bucket, presigned uploads), CloudWatch logs.

Not built yet: hosting the web app on AWS, live board updates over WebSocket, and notifications.

## AI coding tools disclosure

- Claude Code (Anthropic): planning docs, implementation help, unit, API and browser tests, the web UI (screens, the landing page's code-drawn scene, its scroll animation and words, the WebGL snowfall), picking CC0 and Pexels photos, and a usability review of every screen run as a Claude subagent playing a product manager, whose findings shaped the shelter and driver screens. _Keep this list updated._

## Team

_TBD_
