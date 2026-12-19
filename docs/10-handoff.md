# 10 · Handoff: where the backend stands and how to finish it

Written 2026-12-19, when the session paused. Submission deadline: Sun 2026-12-20, 11:59 PM IST.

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

**API suite now: 65 pass, 42 fail.** Every failure belongs to Slices 5, 6 and 7, which aren't built yet. Backend service tests 38/38, domain tests 60/60, `prove-atomic` passes, types and lint clean.

These commits were **not pushed** when this was written. The developer wanted everything pushed together.

## Run the tests

DynamoDB Local runs in Docker. Use the dev `docker-compose.yml`; never `docker-compose.prod.yml` or any `prod:*` script.

```bash
docker compose up -d dynamodb

# API suite (the one to turn green)
DYNAMODB_TEST_ENDPOINT=http://127.0.0.1:8000 pnpm test:api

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

Each slice's full detail is in the plan. In short:

1. **Slice 5 · needs merge, close, org stock** (`tests/api/needs.test.mjs`). This is the riskiest one, because it touches `board/service.ts` next to the atomic claim.
   - Replace every `role === "shelter"` / `"point"` access check with `actsFor` from `auth/places.ts`, so `org` accounts work.
   - Posting the same item again merges into the open need, using an `OPENNEED#shelterId#kind#size` lock item inside the same transaction.
   - Add `POST /needs/:id/close`.
   - Don't reorder the `claim()` transaction items (0 stock, 1 need, 2 claim, 3 event, 4 idempotency). Re-run `prove-atomic` afterwards.
2. **Slice 6 · shelter runs with door codes** (`tests/api/claims.test.mjs`).
   - `GET /claims?shelterId=` lists runs on the way plus today's deliveries (India time, fixed +05:30), using new GSI1 keys `SHELTERCLAIM#shelterId` set on the claim Put.
   - A wrong door code becomes `WRONG_CODE` (400).
   - Delivering before pickup becomes `BAD_STATE`. `rule()` in `shared/errors.ts` gets an optional `code` argument for this.
3. **Slice 7 · Cognito** (`tests/api/auth.test.mjs`).
   - A new `infra/lib/auth-stack.ts` holds the user pool, client, `coordinator` group and a PreSignUp Lambda (`apps/backend/src/auth/presignup.ts`).
   - `ApiStack` uses `HttpUserPoolAuthorizer` with public GET routes and `AUTH_MODE=cognito`.
   - The tests already pin these names: `AuthStack` exposes `userPool` and `userPoolClient`; outputs are `UserPoolId` and `UserPoolClientId`; `ApiStack` takes `{table, userPool, userPoolClient}`.
   - The web sends the ID token. `cognito:groups` arrives as a string like `"[coordinator]"`.
4. **Slice 8 · web on the live API.**
   - Store actions call the API when `isMockMode()` is false.
   - `NEXT_PUBLIC_AUTH_MODE=demo` sends the Demo header locally; `cognito` uses plain `fetch` to Cognito, with no Amplify.
   - Keep mock mode working.
5. **Slice 9 · team accounts only by the team.**
   - Remove "Blanket Run team" from `/register` (keep it on `/login`).
   - PreSignUp allows `PreSignUp_AdminCreateUser`.
   - Document `aws cognito-idp admin-create-user` and `admin-add-user-to-group --group-name coordinator`.
6. **Slice 10 · place pin and photo on S3.**
   - Signup and claim require `lat`/`lon` and a photo.
   - The browser uploads straight to S3 with a presigned PUT from `POST /orgs/:id/photo/upload-url`, then `POST /orgs/:id/photo` attaches it.
   - Reads use presigned GET.
   - Locally, add an `s3` service to `docker-compose.yml` using **Adobe S3Mock** (`adobe/s3mock`, port 9090). LocalStack is out: since March 2026 it needs an auth token.
   - New backend dependencies: `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`.
   - Write `tests/api/photos.test.mjs` first, red, then make it pass.
7. **Slice 11 · Playwright.**
   - `@playwright/test` at the repo root, specs in `e2e/`.
   - Run its own backend on 3004 and web on 3003 in live demo-auth mode, at phone and desktop sizes.
   - Don't touch the dev server on 3001 or the Docker backend on 3002.
8. **End-of-spec review**: code review, a coupling check, and a security pass on auth and access rules.

If time runs short, cut Slice 8, then Slice 11's CI job. Keep Slices 5–7: they are the judged backend and AWS work.

## Known fixes for the review pass

- `markCollected` in `apps/backend/src/offers/service.ts` doesn't check offer status, so a driver can mark a withdrawn offer collected. Add `status = ACCEPTED` to its condition.
- `docs/09-ui-and-api-contract.md` still says `GET /pickups?mine=1`. It is now `GET /pickups/mine`, because API Gateway can only require login per path, not per query string.
- Git warns about CRLF to LF on several files. This is harmless; a `.gitattributes` with `* text=auto eol=lf` would quiet it.
- No test checks that error bodies never contain a stack trace or table key. Add one in the review.

## Rules that still apply

From `CLAUDE.md`:
- Managed AWS for every layer.
- DynamoDB only.
- Never weaken the invariants in `docs/05-data-model.md`.
- Keep `prove-atomic` passing.
- Never commit `.env`.
- Keep the README AI-tools disclosure current.

Commits follow conventional commits.
