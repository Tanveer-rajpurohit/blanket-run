# 07 · Build plan

Window: Dec 17-20, 2026. **Today is Dec 18**, so about two and a half days remain. Adjust the deadline hour once confirmed on the official page `[verify]`. Do the work in this order; each stage ends with something demoable.

## Principles

- Vertical slices. Deploy early and often; a deployed ugly slice beats a local pretty one.
- Keep shared pieces (UI primitives, router, error handling) in one place and reuse them across screens.
- No unrequested scope. Stretch items only after the Must list is green.
- Each service in the architecture must be live by the end or be removed from the claims.

## Stage 0 - Scaffold (about 1.5 h)

- Monorepo scaffold, shared packages, UI primitives and theme.
- `pnpm install`, `pnpm dev` runs with mock board data.
- CDK app skeleton (`infra/`). Deploys run from the CLI; Amplify Hosting builds the web app from the repo. GitHub only hosts the code and runs lint/test.
- **Exit:** blank themed app + `cdk synth` passes.

## Stage 1 - The core (about 6 h) - **the judged heart** (DONE except live deploy)

Built in `apps/backend`: DynamoDB service (claim, pickup, deliver, release, acknowledge, expire sweep, need edit/cancel, stock, suggestions), HTTP router, local server, Lambda adapter, `ApiStack` (HTTP API + Lambda + 1-minute sweeper), 19 tests against DynamoDB Local, `prove-atomic` over HTTP. Remaining: `cdk deploy` with real AWS credentials and run `prove-atomic` against the deployed URL.

- DynamoDB table + GSIs in CDK.
- `board/service.ts`: list board, create stock, create need, **atomic claim**, release, deliver, idempotency, event log.
- `scripts/prove-atomic.mjs` and invariant tests.
- Lambda wrapper around the router, API Gateway HTTP API, deploy.
- **Exit:** curl against the deployed API: 20 concurrent claims, 0 oversells.

## Stage 2 - UI on the live API (about 8 h)

- Landing, role picker, board list, claim sheet, claim detail, post need, log stock (manual first).
- Cognito pool + groups, demo role switcher, JWT verify in Lambda.
- Amplify Hosting connected, public URL up.
- **Exit:** a stranger can open the URL, pick a role and complete a claim to delivery.

## Stage 3 - AWS depth, the "points" stage (about 8 h)

In priority order:

1. S3 photo upload + Bedrock vision count (port `photos` + `analysis`).
2. Streams -> `fanout` Lambda -> WebSocket live board.
3. Stream -> SNS -> SES notifications + in-app notifications; changed-need warning.
4. Step Functions lease + auto release; TTL backup.
5. Bedrock text parser for WhatsApp need messages.
6. Amazon Location: geocode + distance ranking + dark map.
7. CloudWatch dashboard + `ClaimConflict` metric; Secrets/SSM config.
8. EventBridge Pipes wiring, X-Ray, WAF (stretch).

## Stage 4 - Polish (about 5 h)

- Motion, empty/error/conflict states, mobile pass, reduced-motion check, accessibility pass.
- `pnpm seed`, Playwright specs for claim race and the main flows.
- Impact page.

## Stage 5 - Ship (about 4 h)

- Architecture diagram image, README, writeup.
- Record video (rehearse first), upload, submit.
- Flip repo to public; secrets scan.

## Team split suggestion (edit to the real team)

| Person | Owns |
|---|---|
| A - backend/infra | Stage 1, CDK, Lambda, DynamoDB, Streams, Step Functions |
| B - frontend | Stage 2 UI, motion, map, mobile |
| C - AI + integrations | Photo/Bedrock, intake parser, SES/SNS, Location, demo data + video |

Integrate at the end of each stage on `main`; short-lived branches; no one waits more than an hour for a merge.

## Risks and fallbacks

| Risk | Fallback |
|---|---|
| Bedrock model not enabled / throttled in ap-south-1 | Switch region or model; ship manual entry (already supported). Never block the demo on AI. |
| WebSocket setup eats time | 3 s polling of `/board` plus a "live" badge; add the socket later. |
| Location Service unavailable in region | Haversine distance in code + our own SVG night-city map (no third-party tiles). |
| Cognito integration slips | Signed demo tokens in dev, swap before the final deploy. |
| CDK deploy failures late | Keep `cdk deploy` green after every stage; never batch infra changes. |
| Credits/cost | Bedrock rate limits; `cdk destroy` after judging. |

## Definition of done for the whole project

- All Must rows in [03-aws-architecture.md](03-aws-architecture.md) are live and demoable.
- Invariants in [05-data-model.md](05-data-model.md) are tested and `prove-atomic` passes.
- Submission checklist in [06-demo-and-submission.md](06-demo-and-submission.md) is fully ticked.
