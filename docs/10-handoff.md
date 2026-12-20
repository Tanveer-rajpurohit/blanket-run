# 10 · Handoff: where the backend stands and how to finish it

Written 2026-12-19, last updated 2026-12-20. Submission deadline: Sun 2026-12-20, 11:59 PM IST.

**State on 2026-12-20: the product is complete locally. Only the AWS work below is left.**

## The method

Red, green, refactor, slice by slice:

1. Every API test was written first, and committed failing.
2. Each slice is one commit that turns its tests green.
3. Cleanup comes last.

| File | What it is |
|---|---|
| [`docs/specs/backend-complete-spec.md`](specs/backend-complete-spec.md) | What to build: 11 slices, each with ticked or unticked checks. A tick means its test passes |
| [`docs/plans/backend-complete-plan.md`](plans/backend-complete-plan.md) | How to build it: per slice, the files, function names and signatures, control flow, and decisions already made. Follow it; don't reopen the decisions |
| `tests/api/*.test.mjs` | The failing tests. Don't rewrite them to pass. Fix a test only if it contradicts the spec, and say why in the commit |
| [`docs/09-ui-and-api-contract.md`](09-ui-and-api-contract.md) | Which web action maps to which endpoint |
| `apps/web/lib/demo/store.ts` | The reference behaviour and the exact error messages the screens show |

## Done (local commits, oldest first)

| Commit | Slice | Result |
|---|---|---|
| `fab3c70` | 0 · failing suite, `pnpm test:api`, CI job | 107 tests |
| `5f5c38f` | plan update: Slices 9–11 added | docs |
| `73bdcbb` | 1 · donor offers items | green |
| `ab59efc` | 2 · place accepts, declines, receives (stock rises once) | green |
| `c3669c1` | 3 · driver pickups (10 drivers racing, exactly 1 wins) | green |
| `68eedf9` | 4 · chat threads (review, offer, run) | green |
| PR #1 (`feat/needs-runs-cognito`), merged | 5, 6, 7 · needs merge and close, shelter runs, Cognito | green |
| `feat/live-api-and-photos` branch | 8, 9, 10, 11 · web on the live API, team accounts, pin and photo, browser tests | green |
| 2026-12-20 on `main` | CI time caps; one night-blue accent; photos for items and roles; per-role UI pass; request timeouts; error-leak tests | green |

**API suite now: 125 pass, browser tests 18 of 18 (9 flows at phone and desktop size).** Not yet deployed, so a real Cognito token round trip is still to be checked by hand. Backend service tests 42/42, domain tests 60/60, `prove-atomic` passes, types and lint clean.

## Run the tests

DynamoDB Local runs in Docker. Use the dev `docker-compose.yml`; never `docker-compose.prod.yml` or any `prod:*` script.

```bash
docker compose up -d dynamodb s3

# API suite
DYNAMODB_TEST_ENDPOINT=http://127.0.0.1:8000 S3_ENDPOINT=http://127.0.0.1:9090 pnpm test:api

# browser tests: own web app on 3003 and API on 3004, so stop `pnpm dev` first (Next runs one dev server per app)
pnpm test:e2e

# one file
DYNAMODB_TEST_ENDPOINT=http://127.0.0.1:8000 node --experimental-strip-types --no-warnings --test tests/api/needs.test.mjs

# backend service tests (needs DYNAMODB_TEST_ENDPOINT; DYNAMODB_ENDPOINT alone runs 0 tests)
cd apps/backend && DYNAMODB_TEST_ENDPOINT=http://127.0.0.1:8000 pnpm test

# domain rules, atomic-claim proof, types, lint
pnpm --filter @repo/domain test
DYNAMODB_ENDPOINT=http://127.0.0.1:8000 pnpm --filter backend prove-atomic
pnpm check-types && pnpm lint
```

`prove-atomic` writes its scenario into the local `BlanketRunTable`.

## What's left, in order

Deployed on 2026-12-20: the CDK stacks in ap-south-1, Amplify Hosting from `main` of `Tanveer-rajpurohit/blanket-run` (a fork, because Amplify needs the repo owner to link it), the team account and four place accounts in Cognito, and seed data in the live table (`pnpm --filter backend seed:aws`). On the live API a request with no token or a forged token gets 401, and a place account gets 403 on the team's review queue. Live link and accounts: the README's "Live demo".

1. **Submission**: demo video and writeup ([06-demo-and-submission.md](06-demo-and-submission.md)).
2. **After judging**: `pnpm --filter infra destroy`, delete the Amplify app, delete the `claude` IAM access key.

Keep the fork in step: Amplify builds only the fork's `main`, so push there too (`git push <fork remote> main`). AWS CLI v1 downloads any argument that starts with `https://`; pass such values inside `--cli-input-json`.

Done on 2026-12-20 and no longer on this list: the error-body test (`tests/api/auth.test.mjs`, "error bodies": no stack, table key or table name in any refusal), and a client timeout of 20 s on every API and Cognito call, longer than the Lambda's 15 s.

Not done: a separate formal security review of auth and access rules. Those rules are covered by the API suite (role and ownership refusals per endpoint), so it is optional before submission.

If DynamoDB Local stops answering in Docker (the API then hangs with no log line), `docker restart blanket-run-dynamodb-1` brings it back with its data.

## Rules that still apply

From `CLAUDE.md`:
- Managed AWS for every layer.
- DynamoDB only.
- Never weaken the invariants in `docs/05-data-model.md`.
- Keep `prove-atomic` passing.
- Never commit `.env`.
- Keep the README AI-tools disclosure current.

Commits follow conventional commits.
