# Plan: Complete backend, test-first

Spec: `docs/specs/backend-complete-spec.md` (confirmed 2026-12-19).
HEAD at authoring: `8c9929c967574e04637a96e244b195302544bcec` (context: `.claude/bee-context.local.md`).
Process tier: full · Risk: HIGH · High-risk surface: authorization (every slice), auth (Slice 7).

## Global

**Style.** Keep the existing layered shape: `http/router.ts` (zod `parse` at the boundary, no rules) → service modules (`fn(actor, ...)`, throw `AppError`) → `db/*` helpers and `@repo/domain` rules. Dependency direction: router → service → db/domain; domain never imports backend; services never import router. One service module per aggregate: existing `orgs/`, `board/`, new `offers/` and `threads/`. Shared access rules go in a new `auth/places.ts`, not copied into each service.

**Lexicon (use these names).** Offer, Pickup (an offer's `pickup` field, not its own item), Message, thread (`review:<orgId>`, `offer:<offerId>`, `run:<claimId>`), Need, Claim (the API name; the web says "run"), `deliveryCode` (the web calls it the door code), Actor, placeId, driver = role `volunteer`. Error codes are word for word from the web store: `FORBIDDEN`, `NOT_FOUND`, `INVALID`, `BAD_STATE`, `ALREADY_CLAIMED`, `WALK_IN_ONLY`, `WRONG_CODE`, `STOCK_TOO_LOW`, `UNAUTHENTICATED`, `BUSY`.

**New item keys (record in `docs/05-data-model.md` in Slice 1, before building).**

| Item | PK / SK | Index use |
|---|---|---|
| Offer | `OFFER#id` / `META` | GSI2 `DONOR#donorId` / `createdAt#id` (donor list) · GSI3 `ORGOFFER#orgId` / `createdAt#id` (place list) · GSI1 `PICKUP#OPEN` / `dropOffBy#id` only while ACCEPTED with a pickup area and no driver · GSI4 `DRIVER#driverId` / `createdAt#id` once taken |
| Message | `THREAD#<thread>` / `MSG#<iso>#<rand8>` | none (query by PK, ascending) |
| Open-need lock | `OPENNEED#shelterId#kind#size` / `META` `{needId}` | none |
| Membership | `USER#sub` / `META` `{placeId, role}` | none (Slice 7) |
| Claim (existing, add) | — | GSI1 `SHELTERCLAIM#shelterId` / `createdAt#id` (GSI1 is unused on claims today) |

**Decisions resolved at planning (the executor does not reopen them).**
- **Org role.** An `org` actor with `placeId` passes the same checks as `shelter` or `point` for that place. One helper, `actsFor(actor, placeId)`, replaces every `role === "shelter"`/`"point"` check in `board/service.ts`.
- **Error codes.** `rule()` gains an optional 4th `code` argument. Existing calls keep `CONFLICT`, so existing tests stay green. New calls, and the two changed ones ("pick the bundle up first" → `BAD_STATE`, wrong code → `WRONG_CODE` with status 400), pass a code.
- **Concurrency.** Every race the spec names uses a DynamoDB condition, never a read-then-write:
  - accept, decline, receive and withdraw: `status = :from`
  - take a pickup: `attribute_not_exists(pickup.driverId) AND status = ACCEPTED`
  - receive plus stock: a transaction with the offer Update (condition `status = ACCEPTED`) and one `ADD qty` per stock item
  - need merge: an `OPENNEED` lock with `attribute_not_exists` in the same transaction as the need Put. If the lock fails, retry as an Update on the locked need (`nrev` optimistic loop, `MAX_ATTEMPTS`), keeping the sooner `neededBy`
- **Close vs cancel.** `POST /needs/:id/close` sets `total = claimed + delivered` and `open = 0`, removes the GSI1 keys and deletes the `OPENNEED` lock. Claims are not flagged. The existing `PATCH /needs/:id {cancel}` is unchanged.
- **"Today" in India.** Use the fixed +05:30 offset; India has no DST. The day starts at `YYYY-MM-DDT00:00:00+05:30`.
- **Driver's pickups route.** `GET /api/pickups/mine` instead of `?mine=1`. API Gateway attaches authorizers per route path, not per query string, and the open list must stay public. `GET /api/pickups` serves the open list. Update the spec's API shape note in the same commit.
- **Cognito.**
  - CDK `UserPool` with `customAttributes: { role: new StringAttribute({ mutable: false }) }`, email sign-in, self sign-up.
  - A `CfnUserPoolGroup` named `coordinator`.
  - A `PRE_SIGN_UP` Lambda trigger (`apps/backend/src/auth/presignup.ts`, export `presignup`). It rejects any `custom:role` outside `donor|volunteer|org` and sets `autoConfirmUser` and `autoVerifyEmail` to true.
  - App client: `generateSecret: false`, `authFlows: { userPassword: true }`.
  - `HttpUserPoolAuthorizer` from `aws-cdk-lib/aws-apigatewayv2-authorizers` with `userPoolClients: [client]` on `ANY /api/{proxy+}`. Explicit public routes have no authorizer: `GET /api/health`, `/api/atlas`, `/api/board`, `/api/pickups`, `/api/needs/{id}/suggestions`.
  - The Lambda env sets `AUTH_MODE=cognito`.
  - The web sends the **ID token**: it carries `custom:role`, `name`, `email` and an `aud` equal to the client id, which the authorizer checks. No JWT library goes in the backend.
- **Claims to Actor.** `lambda.ts` reads `event.requestContext.authorizer?.jwt?.claims` and passes it to `handle` as a third argument.
  - `id = sub`, `name = name ?? email`.
  - `role = "coordinator"` when `cognito:groups` contains `coordinator`. Accept a JSON array, a bracketed space-separated string like `"[coordinator]"`, or a plain string; the HTTP API flattens arrays. Otherwise the role is `custom:role`.
  - `placeId` comes only from the `USER#sub` membership item, written by `signup` and `claimListing`. Never from the request.
  - In `cognito` mode the `Demo` header is ignored and the request becomes `UNAUTHENTICATED`.
- **Web auth (Slice 8).** Plain `fetch` to `https://cognito-idp.<region>.amazonaws.com/`, header `Content-Type: application/x-amz-json-1.1`:
  - `X-Amz-Target: AWSCognitoIdentityProviderService.SignUp`, then `.InitiateAuth` with `AuthFlow: "USER_PASSWORD_AUTH"`.
  - Keep `AuthenticationResult.IdToken` and send it as `Authorization: Bearer <IdToken>`.
  - No Amplify or new dependency.

**Tier distribution.** 4 best · 8 excellent · 0 fast (Slices 0–4, 6, 9 and 11 excellent; Slices 5, 7, 8 and 10 best). Every slice after Slice 0 that changes access rules is floored at ≥ excellent.

**Commit cadence (developer's instruction, updated 2026-12-19).**
1. Slice 0 is the red commit.
2. Each green slice is one commit.
3. Refactor commits.

**Do not push.** All commits are pushed together at the end so the team tests everything at once.

Conventional commits, the developer as author, trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

---

## Slice 0: Red suite (all failing API tests, harness, CI step)

- **ACs.** The spec's Delivery order step 1, the Slice 1 harness ACs (`pnpm test:api`, CI step), and the test side of every AC in Slices 1–7.
- **Design intent.** Write every HTTP-level test before any backend change. The tests must fail on assertions (404 route, wrong code or shape), never on harness crashes.
- **Structure.**
  - `tests/api/_harness.mjs`:
    - `startApi(): Promise<{ url, stop }>`: `startDynamo()` from `apps/backend/scripts/_dynamo.mjs`, set `DYNAMODB_ENDPOINT`, `AUTH_MODE=demo`, then dynamic import of `apps/backend/src/http/server.ts` and listen on port 0.
    - `as(role, id, placeId?)`: returns `{ get(path), post(path, body) }`, sending `Authorization: Demo role:id[:placeId]` and returning `{ status, body }`.
    - `seedPlaces()`: one verified shelter-and-point that takes donations, one verified shelter that houses people, one unverified place, with stock. It goes through existing services (`orgs/service.ts` signup/approve, `board/service.ts` adjustStock) as a coordinator actor.
    - `expectError(res, code, message?)`.
  - `tests/api/offers.test.mjs` (Slices 1 and 2), `pickups.test.mjs` (Slice 3), `threads.test.mjs` (Slice 4), `needs.test.mjs` (Slice 5), `claims.test.mjs` (Slice 6), `auth.test.mjs` (Slice 7):
    - Unit-level `identityFromClaims` cases import `apps/backend/src/auth/identity.ts`.
    - `presignup` cases import `apps/backend/src/auth/presignup.ts`.
    - A CDK assertion case builds the stacks and checks them with `Template.fromStack` (from `aws-cdk-lib/assertions`, already installed): a UserPool, the user-pool authorizer on the proxy route, public routes without one, `AUTH_MODE` cognito.
    - Imports of not-yet-existing modules use dynamic `import()` inside the test, so a missing module fails that test, not the file.
  - Root `package.json` script `"test:api": "node --experimental-strip-types --test --test-concurrency=1 tests/api/*.test.mjs"`.
  - `.github/workflows/ci.yml`: new job `api-tests` with service `amazon/dynamodb-local:2.6.1` on port 8000, env `DYNAMODB_TEST_ENDPOINT=http://localhost:8000`, steps pnpm install, `pnpm --filter backend test`, `pnpm test:api`. Add `DYNAMODB_TEST_ENDPOINT`, `AUTH_MODE` and `COGNITO_*` to turbo.json passthrough.
- **Collaborators.** Tests talk only HTTP to `createApiServer`, except the auth unit cases and the CDK assertions noted above. Seeding goes through services, never raw table writes, so the tests don't depend on key shapes.
- **Control flow.** One `before` per file starts the API and seeds, one `after` stops it. Each `test` is independent: it creates its own offer, need or claim with unique ids. Concurrency ACs use `Promise.all` over N identical requests, then assert exactly one success and N−1 of the named code.
- **Test strategy.** New files only. The existing `apps/backend/tests/*.test.mjs` are untouched. One `test()` per spec AC, named for the behaviour (for example "ten drivers race for one pickup: exactly one wins"). Assert status and `body.error.code`, and the message word for word where the spec quotes it.
- **Environment fact to probe.** Locally, use `docker compose up -d dynamodb` and `DYNAMODB_TEST_ENDPOINT=http://127.0.0.1:8000`; `.tools/dynamodb-local` is absent. Record the exact command in `docs/08-backend.md`.
- **Standards.** `tdd-practices`: behaviour-based names, one behaviour per test, independence, meaningful assertions. `clean-code`: the harness hides transport, tests read as user stories.
- **Build tier.** excellent.
- **Quality checks.**
  - `pnpm test:api` runs to completion and reports failures as assertion failures, not harness or import crashes.
  - Every spec AC in Slices 1–7 maps to at least one named test.
  - No test reads or writes table keys directly.
  - The existing `apps/backend` tests, the domain tests and `prove-atomic.mjs` still pass (nothing under `apps/` or `packages/` changed except CI and turbo config).
  - Commit is `test(api): failing suite for offers, pickups, threads, needs, claims, auth` (committed locally as fab3c70).

## Slice 1: A donor offers items (floored ≥ excellent: authorization)

- **ACs.** Spec Slice 1 (the harness ACs are done in Slice 0).
- **Design intent.** A new `offers` service owns the Offer aggregate: create and list. It reuses domain `assertCanOffer` for the rules.
- **Structure.**
  - `apps/backend/src/offers/service.ts`:
    - `createOffer(actor: Actor, input: OfferInput): Promise<OfferView>`
    - `myOffers(actor: Actor): Promise<OfferView[]>`
    - `toView(offer: OfferItem, actor: Actor): OfferView` strips `donorPhone` and `orgPhone` unless allowed.
    - Types `OfferInput { orgId; items: ItemCounts; dropOffBy: string; phone: string; note?: string; pickupArea?: string }`, `OfferItem`, `OfferView`.
  - `apps/backend/src/auth/places.ts`:
    - `actsFor(actor: Actor, placeId: string): boolean`
    - `asViewer(actor: Actor): Viewer` (moved from orgs `viewer`; orgs imports it)
    - `asAppError(e: unknown): never` (moved from orgs)
  - Router: `POST offers`, `GET offers` (with `mine=1`), zod `offerInput` (items record keyed `kind:size`, values 1..500, at least one; phone like the web `PHONE`; note ≤ 500; pickupArea ≤ 120).
  - `docs/05-data-model.md`: the new item table from Global.
- **Collaborators.** Reads `ORG#id` via `get`, writes one Put with `attribute_not_exists(PK)`. Domain `assertCanOffer(org, asViewer(actor))` → `asAppError`. `orgName` is denormalised onto the offer.
- **Control flow.** Guards in order: actor role donor (domain message), org exists (`NOT_FOUND` "This place is not on Blanket Run."), `assertCanOffer`, items non-empty (`INVALID` "Add at least one item."). Then Put. List: query GSI2 `DONOR#id`, descending.
- **Test strategy.** Covered by `tests/api/offers.test.mjs` (Slice 1 tests) from Slice 0. Write no new tests. Fix a test only if it contradicts the spec, and say so in the commit body.
- **Standards.** `clean-code`: SRP (service owns rules, router owns parsing), no duplicated role logic. `architecture-patterns`: the domain stays pure.
- **Build tier.** excellent (floored).
- **Quality checks.**
  - `actsFor` is the only place-membership check in `offers/` and `orgs/`.
  - `donorPhone` is absent from any view returned to someone `canSeeOfferContact` denies.
  - Slice 1 tests green, earlier suites still green.

## Slice 2: The place answers an offer (floored ≥ excellent: authorization)

- **ACs.** Spec Slice 2.
- **Design intent.** Offer state moves are status-conditional updates driven by domain `nextOfferStatus`. Receive is one transaction that also raises stock.
- **Structure.**
  - `offers/service.ts`:
    - `placeOffers(actor, orgId): Promise<OfferView[]>`
    - `moveOffer(actor, offerId, action: OfferAction, reason?: string): Promise<OfferView>`
  - Router: `GET orgs/:id/offers`, `POST offers/:id/{accept|decline|receive|withdraw}`. The decline body is `{reason}`, 1..120 chars, trimmed; missing reason → `INVALID`.
- **Collaborators.** `nextOfferStatus` and `canSeeOfferContact` from domain. Receive builds a `transact` with the offer Update (condition `status = :ACCEPTED`) and one Update per item on `POINT#orgId / STOCK#kind#size` using `ADD qty :n`. The stock row is created if absent, with the same attributes `adjustStock` writes (reuse its item builder; export it if private).
- **Control flow.** Load the offer (`NOT_FOUND`), then `nextOfferStatus` (FORBIDDEN or BAD_STATE). A conditional write on the `from` status: on `ConditionalCheckFailed`/`TxCancelled`, re-read and map to `BAD_STATE` with the domain message for the new status. Append history `{at, status}`, set `declineReason` on decline, remove the GSI1 pickup keys on any move out of ACCEPTED, and set the GSI1 `PICKUP#OPEN` keys on accept when `pickupArea` is set.
- **Test strategy.** Covered by `offers.test.mjs` (Slice 2 tests) from Slice 0.
- **Standards.** `clean-code`: one transition function, no per-action copy. `tdd-practices`: the race tests stay deterministic.
- **Build tier.** excellent (floored).
- **Quality checks.**
  - Every status change is a conditional write.
  - The double receive raises stock exactly once.
  - The phone is visible only after ACCEPTED.

## Slice 3: Driver pickups (floored ≥ excellent: authorization)

- **ACs.** Spec Slice 3.
- **Design intent.** A pickup is a sub-state of an accepted offer. Take is a single conditional Update; the open list is a GSI1 query.
- **Structure.**
  - `offers/service.ts`:
    - `openPickups(): Promise<PickupView[]>` (no donor name or phone)
    - `myPickups(actor): Promise<OfferView[]>`
    - `takePickup(actor, offerId): Promise<OfferView>`
    - `markCollected(actor, offerId): Promise<OfferView>`
  - Router: public `GET pickups`; `GET pickups/mine`, `POST offers/:id/pickup/take` and `POST offers/:id/pickup/collected` after `requireActor`.
  - Domain: extend `canSeeOfferContact` so the driver on the pickup sees the donor phone. Add the matching case to the domain tests.
- **Control flow.**
  - Take:
    - Role volunteer, else FORBIDDEN "Sign in as a driver to take a pickup."
    - Load the offer, else `NOT_FOUND` "That pickup is gone."
    - Status ACCEPTED with `pickup.area`, else `BAD_STATE` "This offer isn't waiting for a driver."
    - Update with condition `status = ACCEPTED AND attribute_not_exists(pickup.driverId)`: set driver id and name, REMOVE GSI1 keys, SET GSI4 `DRIVER#id`.
    - If the condition fails: re-read. A driver is now set → `ALREADY_CLAIMED`; otherwise `BAD_STATE`.
  - Collected: driver id must match, else FORBIDDEN "Only the driver on this pickup can do this." Set `collectedAt`, with condition `pickup.driverId = :me`.
- **Test strategy.** Covered by `pickups.test.mjs` from Slice 0, plus one new domain test in `packages/domain` for the extended contact rule.
- **Standards.** `clean-code`: intent-revealing names. `architecture-patterns`: domain change has no backend import.
- **Build tier.** excellent (floored).
- **Quality checks.**
  - Ten concurrent takes produce exactly 1 success.
  - The open list never includes `donorName` or `donorPhone`.
  - Domain tests 59+ passing.

## Slice 4: Chat threads (floored ≥ excellent: authorization)

- **ACs.** Spec Slice 4.
- **Design intent.** A `threads` service owns Message items and the per-thread access rule, ported from the web store `canPost`.
- **Structure.**
  - `apps/backend/src/threads/service.ts`:
    - `readThread(actor, thread): Promise<MessageView[]>`
    - `postMessage(actor, thread, text): Promise<MessageView>`
    - `access(actor, thread): Promise<{ speaker: Speaker; author: string }>` throws FORBIDDEN or BAD_STATE
    - `parseThread(raw): { kind: "review"|"offer"|"run"; id: string }`
  - `orgs/service.ts` `reject` posts the coordinator's note via `postMessage` after the status move.
  - Router: `GET` and `POST threads/:thread/messages`. Thread path segment is URL-decoded and matches `^(review|offer|run):[\w-]{1,64}$`. The text is trimmed, 1..1000, else `INVALID` "Write a message first." (empty) or `INVALID` (too long).
- **Control flow.**
  - `access` dispatches on kind:
    - review: `actsFor(orgId)` or coordinator.
    - offer: load the offer. Allowed: donor, `actsFor(orgId)`, `pickup.driverId`, coordinator. Writing needs status ACCEPTED or RECEIVED, else BAD_STATE.
    - run: load the claim. Allowed: volunteer id, `actsFor(pointId)`, `actsFor(shelterId)`, coordinator.
  - Speaker: coordinator → "coordinator", author "Blanket Run team"; place → "org", author the place name; donor → "donor"; volunteer → "driver".
  - Read: query PK ascending.
- **Test strategy.** Covered by `threads.test.mjs` from Slice 0.
- **Standards.** `clean-code`: one access function, no duplicated membership logic.
- **Build tier.** excellent (floored).
- **Quality checks.**
  - Outsiders get FORBIDDEN on read and write.
  - Messages come back oldest first.
  - The reject note shows in the review thread.

## Slice 5: Needs merge, close, org stock (floored ≥ excellent: authorization)

- **ACs.** Spec Slice 5.
- **Design intent.** Widen board access to the `org` role through `actsFor`, add the open-need lock for merge, and add close.
- **Structure.**
  - `board/service.ts`:
    - Replace role checks at :190, :210, :265, :518, :649 and `canSeeCode` :92 with `actsFor`.
    - `createNeed` becomes merge-aware (same signature, returns the merged need).
    - New `closeNeed(actor, needId): Promise<NeedView>`.
  - `adjustStock` messages: "You can only change stock at your own place." and `STOCK_TOO_LOW` "Only N on hand."
  - createNeed: "You can only post needs for your own shelter." and "Only verified shelters can post needs." Total 1..500 → `INVALID`.
  - Router: `POST needs/:id/close`.
- **Control flow.**
  - createNeed: guards. Then, in a loop up to `MAX_ATTEMPTS`, transact a Put of the need and a Put of the lock with `attribute_not_exists`.
    - Lock failed: read the lock's needId, then Update that need: `total += n`, `open += n`, `neededBy = min`, condition `nrev = :seen AND status = OPEN`, bump `nrev` and `ver`. Retry on failure.
    - The lock points to a closed or cancelled need: delete the lock with condition `needId = :old`, then retry.
  - closeNeed: guards, then transact the need Update (`open = 0`, `total = claimed + delivered`, REMOVE GSI1, condition `nrev`) and a lock Delete. Keep `status` OPEN so claimed runs continue.
- **Test strategy.** Covered by `needs.test.mjs` from Slice 0. Re-run `apps/backend/tests/board.test.mjs` and `prove-atomic.mjs`. The claim transaction's item order must not change.
- **Standards.** `clean-code`: no role string literals left in board access checks. `architecture-patterns`: the atomic claim is untouched.
- **Build tier.** best (floored; touches the atomic-claim module).
- **Quality checks.**
  - `prove-atomic.mjs` passes.
  - Two simultaneous posts leave one open need with the summed total.
  - `claim()` item order 0–4 is unchanged.
  - No `role === "shelter"` or `"point"` left in board access checks.

## Slice 6: Shelter runs with door codes (floored ≥ excellent: authorization)

- **ACs.** Spec Slice 6.
- **Design intent.** Index claims by shelter for the arriving and arrived-today list. Align deliver's error codes with the web.
- **Structure.**
  - `board/service.ts`:
    - `shelterClaims(actor, shelterId): Promise<ClaimView[]>`
    - `claim()` additionally SETs `GSI1PK=SHELTERCLAIM#shelterId` and `GSI1SK=createdAt#id` on the claim Put. Same item, same order.
    - `deliver`: wrong code → `AppError(400, "WRONG_CODE", "That code doesn't match. Ask the shelter to read it again.")`; not picked up → `BAD_STATE` "Pick the bundle up before delivering it."
  - `errors.ts`: `rule(cond, msg, status = 409, code?)`.
  - Router: `GET claims?shelterId=`.
- **Control flow.** Guard `actsFor(shelterId)` or coordinator, else FORBIDDEN. Query GSI1. Keep CLAIMED, PICKED_UP and NEEDS_REVIEW, plus DELIVERED whose delivered time is ≥ the start of today at +05:30. Include `deliveryCode`. `getClaim` and `myClaims` for volunteers never include it (`canSeeCode` via `actsFor`).
- **Test strategy.** Covered by `claims.test.mjs` from Slice 0. Re-run the backend board tests; update any assertion on the old FORBIDDEN code for a wrong code, with the reason in the commit body.
- **Build tier.** excellent (floored).
- **Quality checks.**
  - A volunteer view has no `deliveryCode`.
  - The shelter list excludes released, expired and yesterday's deliveries.
  - `prove-atomic.mjs` passes.

## Slice 7: Cognito protects every write (floored ≥ excellent: auth)

- **ACs.** Spec Slice 7.
- **Design intent.** API Gateway verifies tokens; the Lambda only maps trusted claims to an Actor and looks up place membership.
- **Structure.**
  - `auth/identity.ts`:
    - `identityFromClaims(claims: Record<string, unknown>): Promise<Actor>`
    - `parseGroups(raw: unknown): string[]`
    - `identity(request, claims?)` async; `requireActor(request, claims?)` async.
    - In `cognito` mode, Demo is ignored.
  - `auth/membership.ts`: `setMembership(sub, placeId, role)`, `membershipOf(sub)`. `orgs/service.ts` `signup` and `claimListing` call `setMembership`.
  - `auth/presignup.ts`: export `presignup(event)`.
  - `http/router.ts`: `handle(request, path, claims?)`, awaiting the actor.
  - `lambda.ts`: passes `requestContext.authorizer?.jwt?.claims`.
  - `infra/lib/auth-stack.ts` (new `AuthStack`): UserPool, client, coordinator group, presignup NodejsFunction. Outputs `UserPoolId`, `UserPoolClientId`.
  - `infra/lib/api-stack.ts`: props gain `userPool` and `userPoolClient`; `HttpUserPoolAuthorizer` on `/api/{proxy+}`; the explicit public GET routes listed in Global; `AUTH_MODE: "cognito"`.
  - `infra/bin/app.ts` wires `AuthStack` before `ApiStack`.
- **Collaborators.** Membership is read through `get`. The PreSignUp event shape is `{ request: { userAttributes: { "custom:role" } }, response: { autoConfirmUser, autoVerifyEmail } }`. Throw an `Error` with a user-safe message to reject.
- **Control flow.** `identityFromClaims`: missing `sub` → UNAUTHENTICATED. Role precedence: coordinator group, then `custom:role` in `donor|volunteer|org`, else FORBIDDEN. `placeId` comes from membership only, and any client-sent place id is ignored.
- **Test strategy.** Covered by `auth.test.mjs` from Slice 0: claims mapping, groups string forms, Demo refused in cognito mode, presignup cases, CDK template assertions. A real token round trip is verified manually after deploy and noted in `docs/08-backend.md`.
- **Standards.** `security-checklist`: no token parsing in the backend, least privilege (presignup Lambda has no table access).
- **Build tier.** best (floored).
- **Quality checks.**
  - No JWT library added.
  - `Demo` refused when `AUTH_MODE=cognito`.
  - No sign-up path yields coordinator.
  - The client place id is never trusted.
  - `pnpm --filter infra synth` (or the repo's CI synth step) succeeds.

## Slice 8: Web app on the live API (cut first if short on time)

- **ACs.** Spec Slice 8.
- **Design intent.** Keep the demo store as the mock-mode implementation. In live mode each store action calls the API and replaces local state with the response, so every screen stays as it is.
- **Structure.**
  - `apps/web/lib/cognito.ts`: `signUp(email, password, name, role)`, `signIn(email, password): Promise<{ idToken, claims }>`.
  - `apps/web/lib/live.ts`: one function per store action, mapped as in the docs/09 table.
  - `lib/demo/store.ts`: actions branch on `isMockMode()`; in live mode they await `live.*` and set state from the result. Errors become `RuleError` with the API code and message so toasts are unchanged.
  - `AuthForms.tsx` calls `cognito.ts` when live.
  - `AppShell.tsx` shows "View the demo as" only in mock mode.
  - README: one test account per role.
- **Control flow.** Live screens refetch on mount and after each action (TanStack Query invalidation where the screen already uses it). There is no optimistic state.
- **Test strategy.** Browser verification pass (plan-implementer end of spec) at 390 and 1440 against the local API. `pnpm --filter web check-types`, lint and build.
- **Standards.** `apps/web/AGENTS.md`: read `node_modules/next/dist/docs` before the edits. `clean-code`: one adapter module, screens untouched where possible.
- **Build tier.** best.
- **Quality checks.**
  - Mock mode still works with no env set.
  - No token in localStorage other than the ID token, cleared on sign out.
  - Every toast shows the API message.

## Slice 8 addendum: local live mode without Cognito

Live mode must also run locally with no Cognito, for the Slice 11 browser tests. Add `NEXT_PUBLIC_AUTH_MODE` with two values:
- `demo`: the login form sends `Authorization: Demo role:id[:placeId]`. The id is derived from the email; `placeId` comes from the place the account registered or claimed, which the API returns.
- `cognito`: the `cognito.ts` flow.

## Slice 9: Team accounts only by the team (floored ≥ excellent: auth)

- **ACs.** Spec Slice 9.
- **Structure.**
  - `apps/web/components/auth/AuthForms.tsx`: `RegisterForm` passes the role list without `coordinator`; `LoginForm` keeps all four.
  - `auth/presignup.ts`: when `event.triggerSource === "PreSignUp_AdminCreateUser"`, allow a missing `custom:role`. The team creates admins with `aws cognito-idp admin-create-user` and then `admin-add-user-to-group --group-name coordinator`, and the role comes from the group.
  - `docs/08-backend.md`: both commands, plus the local way (the Demo header `coordinator:<id>`).
- **Test strategy.**
  - Add to `tests/api/auth.test.mjs` a presignup case: an AdminCreateUser event with no role is allowed, and a self sign-up with no role is refused.
  - The web change is verified in Slice 11's browser test (no team option on `/register`).
- **Build tier.** excellent (floored).
- **Quality checks.** No register path offers or accepts coordinator. Login still lists the team.

## Slice 10: Place pin and photo on S3 (floored ≥ excellent: authorization)

- **ACs.** Spec Slice 10.
- **Decisions.**
  - Local S3 is **Adobe S3Mock** (`adobe/s3mock`, Apache-2.0, port 9090, path-style; it accepts presigned URLs but does not check their signatures). LocalStack is out: since March 2026 it needs an auth token. Pin the image tag to the latest 4.x.
  - The bucket is created at start with env `COM_ADOBE_TESTING_S3MOCK_STORE_INITIAL_BUCKETS=blanket-run-photos`. Confirm this variable name against the image's README when you add the service.
  - Browser upload CORS is an environment fact. If S3Mock does not return CORS headers for `PUT` from `http://localhost:3001`, add a Next.js rewrite `/s3/:path*` → `http://localhost:9090/:path*` in local live mode and have the API sign URLs against that public base (`S3_PUBLIC_ENDPOINT`).
  - Real S3: the existing photo bucket in `infra/lib/data-stack.ts` gets a CORS rule (`PUT`, `GET` from the web origin) and stays private. Reads use presigned GET URLs that last 1 hour, generated when the atlas, place and queue responses are built.
- **New dependencies (the developer asked for S3).** `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` in `apps/backend`, the same AWS SDK v3 family already used.
- **Structure.**
  - `apps/backend/src/photos/service.ts`:
    - `uploadUrl(actor, orgId, input: { contentType: "image/jpeg"|"image/png"|"image/webp"; size: number }): Promise<{ url: string; key: string; expiresIn: number }>`, using `PutObjectCommand` with ContentType and ContentLength signed, 300 s expiry, key `orgs/<orgId>/<uuid>.<ext>`.
    - `attachPhoto(actor, orgId, key): Promise<void>`: checks the key prefix matches the org and that the object exists (HeadObject), then sets `photoKey` on `ORG#id`.
    - `photoUrl(key): Promise<string>`: presigned GET.
  - Config: `PHOTO_BUCKET`, `S3_ENDPOINT` (local only), `S3_PUBLIC_ENDPOINT` (optional).
  - Router: `POST orgs/:id/photo/upload-url` and `POST orgs/:id/photo` (both need a login; `actsFor(orgId)` or coordinator, else FORBIDDEN). Type or size outside the limits (5 MB) → `INVALID`.
  - Org signup and claim schemas: `lat` and `lon` become required (a place cannot submit without a pin).
  - `orgs/service.ts` atlas, place and queue responses include `photoUrl` when `photoKey` is set.
  - `docker-compose.yml`: service `s3` (S3Mock); backend env `PHOTO_BUCKET`, `S3_ENDPOINT=http://s3:9090`.
  - `apps/web`:
    - `OrgForm.tsx` gets a pin step: a small MapLibre map with a draggable marker. It is centred by GPS or by the existing `AreaSearch` combobox, and the submit is blocked until the pin is set.
    - A photo step: a file input (accept jpeg, png, webp, max 5 MB, with a preview), upload by `fetch(url, { method: "PUT" })` and then attach.
    - `PlaceCard`, `PlaceDetail` and `ReviewQueue` render `photoUrl` with `next/image` (`unoptimized` for presigned URLs) and fall back to `PlaceArt`.
    - In mock mode, keep the photo as an object URL in the demo store so the screens look the same.
- **Test strategy.**
  - New `tests/api/photos.test.mjs` with the harness starting S3Mock through `S3_ENDPOINT` (`docker compose up -d s3`):
    - an upload URL for an own place
    - FORBIDDEN for another place
    - INVALID type and size
    - attach after a real PUT to the URL
    - the atlas then shows `photoUrl`
    - signup without lat and lon gives INVALID
  - Write the tests first and commit them red, in their own commit, then green.
- **Build tier.** best (floored; new dependency, infra, web).
- **Quality checks.**
  - The API never receives file bytes.
  - The bucket stays private.
  - Keys are scoped to the org prefix.
  - Mock mode still works.
  - `docker compose up` brings up `s3`.

## Slice 11: Playwright end-to-end

- **ACs.** Spec Slice 11.
- **Decisions.**
  - `@playwright/test` as a root dev dependency (the developer asked for it), Chromium only.
  - `e2e/` at the repo root, `playwright.config.ts` at the root.
  - Two `webServer` entries:
    - the backend via `node --experimental-strip-types apps/backend/src/local.ts` on port 3004, with `AUTH_MODE=demo`, `DYNAMODB_ENDPOINT=http://127.0.0.1:8000`, a fresh `TABLE_NAME=e2e-<timestamp>` created and seeded on start, and `S3_ENDPOINT=http://127.0.0.1:9090`
    - the web via `pnpm --filter web exec next dev -p 3003`, with `NEXT_PUBLIC_USE_MOCK=false`, `NEXT_PUBLIC_API_URL=http://127.0.0.1:3004/api` and `NEXT_PUBLIC_AUTH_MODE=demo`
  - Do not touch the dev server on 3001 or the Docker backend on 3002.
  - Projects: `phone` (390×844) and `desktop` (1440×900).
  - Root script `test:e2e`.
  - CI: add a job after `api-tests` if it fits in the time; otherwise local only, noted in docs.
- **Structure.** `e2e/fixtures.ts`: `loginAs(page, role, email)`, `registerPlace(page, { pin, photoPath })`, one fixture photo under `e2e/fixtures/` (reuse a CC0 image from `apps/web/public/images/auth/`). Specs: `place-onboarding.spec.ts`, `donor-offer.spec.ts`, `driver-pickup.spec.ts`, `driver-delivery.spec.ts`.
- **Test strategy.** Locate by role and accessible name; no CSS selectors. One flow per spec.
- **Build tier.** excellent.
- **Quality checks.**
  - `pnpm test:e2e` is green on both projects.
  - No reliance on demo-store state.
  - Each spec seeds through the UI or API, not shared state.

## End-of-spec review

- `reviewer` at best: whole diff against the spec.
- `review-coupling` at excellent (mandatory, floored slices): new `auth/places.ts` and `threads` dependencies, and the direction router → service → db/domain.
- `security-reviewer` at best (floored auth and authorization): role checks, token-to-actor mapping, phone exposure, error bodies (no stack or keys).
- `review-tests` at excellent: race tests are deterministic and no test is coupled to table keys.

## Escalation Log
