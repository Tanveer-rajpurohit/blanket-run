# Blanket Run

A live volunteer board that gets every donated blanket and jacket to the shelter that needs it tonight, with no double claims.

Built for **Winter Hacks 2026** (WeMakeDevs x AWS Builder Center), Dec 17-20, 2026.

**Live: https://main.d2de9amcr7fd7b.amplifyapp.com**

## The problem

Every winter people in Delhi give blankets and jackets, and night shelters run short of them. The two rarely meet at the right time. Donations pile up at a community hall while a shelter across the river runs out. When volunteers coordinate on WhatsApp, two of them often drive to the same pile, or a shelter gets twice what it asked for while the next one gets nothing.

## What Blanket Run does

One shared map of the city tonight: which shelters are short and of what, and which drop points hold stock.

| Who | What they do |
|---|---|
| **Donor** | Finds a drop point or shelter near them, tells it what they have, and drops it off once the place says yes. |
| **Shelter** | Posts what it needs tonight ("20 adult blankets by 9 pm"), answers offers, and confirms each delivery with a door code. |
| **Drop point** | Keeps its stock count, accepts donations, and hands bundles to drivers. |
| **Driver** | Takes a delivery from a drop point to a shelter, picks it up, and closes it with the shelter's door code. |
| **Blanket Run team** | Checks every new place before donors can send it anything, and talks to its owner in the place's chat. |

## The hard part: no double claims

Two drivers can tap the same delivery in the same second. Only one may win, and the stock at the drop point and the open need at the shelter must change together, never one without the other.

Blanket Run does it in one DynamoDB `TransactWriteItems` call: lower the stock, lower the open need and create the claim, each with a condition that the numbers are still there. If anything moved, the whole write fails and the second driver is told it was taken. A claim not picked up within 45 minutes goes back on the map by itself. `pnpm --filter backend prove-atomic` fires 20 claims at once and checks that nothing is ever oversold.

## How it runs on AWS

Everything runs on managed AWS services in Mumbai (`ap-south-1`). There are no servers to look after, and each service bills only when used.

![Blanket Run architecture on AWS](docs/demo-slides/2-architecture.png)

| Service | Its job here |
|---|---|
| **Amplify Hosting** | Builds and serves the web app, and rebuilds it on every push to `main`. |
| **Cognito** | Accounts and sign-in. A sign-up check (Lambda) lets people pick donor, driver or place, never team. Team accounts are added by hand to a `coordinator` group. |
| **API Gateway** | The front door for `/api`. Anything that changes data needs a valid Cognito token; the map and boards are public reads. |
| **Lambda** | The API (the same code runs locally), the lease sweeper and the sign-up check. |
| **DynamoDB** | One table with four indexes, on-demand billing, point-in-time backup and Streams. Conditional writes keep counts from ever going below zero. |
| **S3** | Place photos in a private bucket. Browsers upload and view through short-lived signed links. |
| **EventBridge** | Runs the sweeper every minute. |
| **CloudWatch Logs, IAM, CloudFormation** | Logs kept for a week, one least-privilege role per function, and the whole backend as code with AWS CDK (`infra/`). |

Live updates over WebSocket and email alerts are planned but not built; the map refreshes every 15 seconds. More detail in [docs/03-aws-architecture.md](docs/03-aws-architecture.md), and the cost for a week of judging (about $1 to $3) in [docs/11-aws-costs.md](docs/11-aws-costs.md).

## Tech stack

| Layer | What we use |
|---|---|
| Web | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, MapLibre GL, TanStack Query |
| API | TypeScript on Node 24 in AWS Lambda, zod for input checks |
| Data | DynamoDB, one table, conditional transactions for claims |
| Auth | Amazon Cognito, JWT checked by API Gateway |
| Infra | AWS CDK (CloudFormation), Amplify Hosting |
| Tests | node:test (rules, API, services), Playwright (browser), GitHub Actions |
| Tooling | pnpm workspaces, Turborepo |

## Try it

Open the live link, choose a role on the login page, and sign up with any email and a password of 8 or more characters. Donors and drivers can start right away. A new shelter or drop point pins itself on the map, adds a photo, and waits for the team to verify it. The places, stock and needs on the map are demo data at real Delhi NCR localities; their names are illustrative.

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

Pick a role and select **Log in with demo account** to enter directly. Choose **Use email and password** to open a different local account with any email and a password of 8 or more characters. The part before the `@` is the account, so the same email always comes back to the same data. These have data to show:

| Role | Email | Sees |
|---|---|---|
| Shelter or drop point | `owner-seva@example.org` | Seva Night Shelter's page |
| Shelter or drop point | `owner-hauz-khas@example.org` | Hauz Khas Donation Hub, a drop point with stock |
| Driver | `asha@example.org` | deliveries to take |
| Donor | `meera@example.org` | places to give to |
| Blanket Run team | `team@example.org` | places waiting for review |

To test every place from one login, sign in as a shelter or drop point and pick the place from "act as any place" on My place. This switch exists only in this local demo mode.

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

## AI coding tools disclosure

- Codex (OpenAI): one-click local demo sign-in and browser coverage.

- Claude Code (Anthropic): planning docs, implementation help, unit, API and browser tests, the web UI (screens, the landing page's code-drawn scene, its scroll animation and words, the WebGL snowfall), picking CC0 and Pexels photos, and a usability review of every screen run as a Claude subagent playing a product manager, whose findings shaped the shelter and driver screens. _Keep this list updated._

## Team

- Tanveer Singh
- Guru Vyra
- Upasana Singh
