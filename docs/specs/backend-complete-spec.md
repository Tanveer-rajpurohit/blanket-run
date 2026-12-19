# Spec: Complete backend, test-first

## Overview

Every action the web app runs today against its demo store (`apps/web/lib/demo/store.ts`) gets a real API endpoint on Lambda + DynamoDB, protected by Cognito, so Blanket Run works end to end. Work goes red, green, refactor: one pushed commit of failing HTTP tests for every endpoint below, then backend commits per slice until they pass, then a refactor pass.

The demo store is the behavioural reference. Every refusal returns the store's error code and its message, word for word, in `{ error: { code, message } }`, because the screens show that message as is.

## Decisions

Confirmed by the developer on 2026-12-19.

- [x] Reviewed

| # | Question | Decision |
|---|---|---|
| 1 | Where the tests live | New repo-root `tests/api/`: HTTP tests against the local API on DynamoDB Local, run by `pnpm test:api`. Existing service tests stay in `apps/backend/tests/` |
| 2 | Wire the web app to the API now? | Yes, as the last slice (Slice 8), after the backend is green. Cut it first if time runs out |
| 3 | Cognito | Real user pool in `infra/`, tokens checked by API Gateway's built-in JWT authorizer. The `Demo` identity header stays for local tests only and is refused by the deployed API |
| 4 | Commit order | Red commit with all of `tests/api/` (CI fails on purpose), pushed. Then one green commit per slice, then refactor commits. Commits stay local and are pushed together at the end so the team tests everything at once (developer, 2026-12-19) |

## Findings from the code (doc 09 is stale here)

- `POST /needs` and `POST /stock` accept only the `shelter` and `point` roles. An `org` account (the role every place signs in with) is refused, even though doc 09 says it is mapped.
- The delivery code, claim reads and run access check `role === "shelter"` only, so an `org` shelter never sees its door codes.
- A wrong delivery code returns `FORBIDDEN` with a different message. The UI expects `WRONG_CODE`.
- `PATCH /needs/:id {cancel}` cancels the need and flags runs for review. `closeNeed` is a different rule (unclaimed part closes, runs keep going), so it needs its own endpoint.
- Rejecting a place does not post the coordinator's note in the review thread (the store does).
- No `GET /claims?shelterId=`, no offers, pickups or threads exist.
- CI runs lint, types, build and synth, but no tests.

## Slice 1: A donor offers items to a place (walking skeleton and test harness)

- [x] `pnpm test:api` at the repo root starts DynamoDB Local and the API, runs every test in `tests/api/`, and stops both afterwards
- [x] CI runs `pnpm test:api` on every push, using a DynamoDB Local service container
- [x] A donor offers items to a verified place that takes donations, and gets back the offer as `OFFERED` with its items, drop-off time, note and phone
- [x] A donor who asks for a driver gets the offer back with the pickup area and no driver yet
- [x] A donor sees their own offers, newest first, and none of another donor's
- [x] Offering to a place that is not verified is refused with `WALK_IN_ONLY`: "This place is not verified on Blanket Run yet. Please walk in and donate in person."
- [x] Offering to a place that does not take donations is refused with `FORBIDDEN`: "This place does not take donations."
- [x] Offering as anyone but a donor is refused with `FORBIDDEN`: "Sign in as a donor to offer items."
- [x] An offer with no items is refused with `INVALID`: "Add at least one item."
- [x] Offering to an unknown place is refused with `NOT_FOUND`: "This place is not on Blanket Run."
- [x] Any write without a signed-in user is refused with `UNAUTHENTICATED`: "Sign in to continue."

## Slice 2: The place answers an offer

- [x] A place member sees every offer made to their place, newest first
- [x] A coordinator sees any place's offers
- [x] A donor or a member of another place asking for a place's offers is refused with `FORBIDDEN`
- [x] The place accepts an offer and it becomes `ACCEPTED`, with the time added to its history
- [x] The place declines with a reason, the offer becomes `DECLINED`, and the donor sees that reason on their offer
- [x] Declining without a reason is refused with `INVALID`
- [x] The place does not see the donor's phone, and the donor does not see the place's phone, until the offer is accepted; after that both see it
- [x] The place marks an accepted offer received, it becomes `RECEIVED`, and the place's stock on the map goes up by exactly the offered items
- [x] Two "received" requests sent at the same moment raise stock once
- [x] Accept and decline sent at the same moment: one wins, the other is refused with `BAD_STATE`
- [x] Anyone but the receiving place (or a coordinator) answering is refused with `FORBIDDEN`: "Only the receiving organisation can do this."
- [x] The donor withdraws an offered or accepted offer and it becomes `WITHDRAWN`; another donor trying is refused with `FORBIDDEN`: "Only the donor can withdraw this offer."
- [x] A move the offer's status does not allow is refused with `BAD_STATE`, for example "This offer is declined and cannot be changed that way."

## Slice 3: A driver collects a donor's pickup

- [x] Anyone, signed in or not, sees open pickups: accepted offers that asked for a driver and have none yet, with the area, items and place
- [x] Open pickups never show the donor's name or phone
- [x] A driver takes a pickup, it leaves the open list, and it shows in the driver's own pickups with the donor's phone
- [x] Ten drivers taking the same pickup at the same moment: exactly one gets it, the rest are refused with `ALREADY_CLAIMED`: "Another driver just took this pickup."
- [x] Anyone but a driver taking a pickup is refused with `FORBIDDEN`: "Sign in as a driver to take a pickup."
- [x] Taking an offer that is not accepted, or that did not ask for a driver, is refused with `BAD_STATE`: "This offer isn't waiting for a driver."
- [x] Taking an unknown offer is refused with `NOT_FOUND`: "That pickup is gone."
- [x] The driver on the pickup marks it collected, and the donor and the place see the collected time
- [x] Anyone but the driver on the pickup marking it collected is refused with `FORBIDDEN`: "Only the driver on this pickup can do this."
- [x] A withdrawn offer leaves the open list, and taking it is refused with `BAD_STATE`

## Slice 4: Chat threads

- [x] A person in a thread reads its messages oldest first
- [x] A person in a thread posts a message, which comes back with the speaker (`coordinator`, `org`, `donor` or `driver`), the author name and the time
- [x] The author shows as the place's name for a place member and "Blanket Run team" for a coordinator
- [x] A review thread is open only to that place's members and coordinators
- [x] An offer thread is open to the donor, the place, the driver once they take the pickup, and coordinators
- [x] A run thread is open to its driver, the drop point's members, the shelter's members and coordinators
- [x] Anyone else reading or writing a thread is refused with `FORBIDDEN`: "Only the people in this conversation can write here."
- [x] Writing on an offer thread before the place accepts the offer is refused with `BAD_STATE`
- [x] An empty or blank message is refused with `INVALID`: "Write a message first."
- [x] A message over 1,000 characters is refused with `INVALID`
- [x] Sending a place back posts the coordinator's note in that place's review thread

## Slice 5: A place posts needs and keeps its stock

- [x] A verified shelter's own member posts a need, and it shows on the map with the full count open
- [x] Posting again for an item that already has an open need adds to that need's total and open count, keeps the sooner deadline, and creates no second need
- [x] Two posts for the same item at the same moment leave one open need whose total is the sum of both
- [x] Posting for an item whose earlier need is closed creates a new need
- [x] Posting for another place is refused with `FORBIDDEN`: "You can only post needs for your own shelter."
- [x] Posting for a place that is not verified or does not house people is refused with `FORBIDDEN`: "Only verified shelters can post needs."
- [x] Asking for fewer than 1 or more than 500 items is refused with `INVALID`
- [x] Closing a need sets its open count to 0, sets its total to what is already claimed or delivered, and takes it off the board
- [x] Runs already claimed on a closed need can still be picked up and delivered
- [x] Closing another place's need is refused with `FORBIDDEN`: "You can only close needs for your own shelter."
- [x] A drop point's own member adds or removes stock; another place's member is refused with `FORBIDDEN`: "You can only change stock at your own place."
- [x] Removing more than is on hand is refused with `STOCK_TOO_LOW`: "Only N on hand." (N is the count on hand)

## Slice 6: A shelter sees runs arriving, with door codes

- [x] A shelter's member lists its runs: every run on the way (claimed, picked up, or waiting for review) plus runs delivered today, India time
- [x] Each run in the shelter's list carries its door code
- [x] Runs delivered before today, released, or expired are not in the list
- [x] A coordinator lists any shelter's runs, with door codes
- [x] A member of another place, a donor or a driver asking for a shelter's runs is refused with `FORBIDDEN`
- [x] A driver's own run list and run details never include the door code
- [x] The driver enters the shelter's door code, the run becomes `DELIVERED`, and it moves to the shelter's delivered-today list
- [x] A wrong door code is refused with `WRONG_CODE`: "That code doesn't match. Ask the shelter to read it again."
- [x] Delivering a run that is not picked up is refused with `BAD_STATE`: "Pick the bundle up before delivering it."

## Slice 7: Cognito sign-in protects every write

- [x] The deployed stack has a Cognito user pool and an app client, and prints their ids
- [x] A request with a valid Cognito token acts as that user, with the token's user id and name
- [ ] The deployed API refuses a write with no token, an expired token or a forged token, before it reaches the backend
- [x] The map, the board, open pickups and the health check answer without a token
- [x] A new account picks donor, driver or place at sign-up; no sign-up can make itself a coordinator
- [x] Only users in the coordinator group act as coordinators
- [x] A place account acts only for the place it registered or claimed; a place id sent by the client is ignored
- [x] The deployed API refuses the `Demo` identity header
- [x] The local API and the tests keep working with the `Demo` identity header

## Slice 8: The web app runs on the live API (cut first if short on time)

- [ ] With mock mode off, a user signs up and signs in with Cognito from `/login` and `/register`
- [x] A donor offers items, sees the place's answer and chats on the offer, with nothing kept only in the browser
- [x] A driver takes a pickup, marks it collected, claims a run, and delivers it with the door code
- [x] A shelter accepts, declines and receives offers, posts and closes needs, and reads door codes for runs on the way
- [x] A coordinator verifies or sends back a place from the queue and chats in its review thread
- [x] Every refusal shows the API's message as the toast
- [x] The "View the demo as" switcher shows only in mock mode
- [ ] The README lists one test account per role for judges

## Slice 9: Only the Blanket Run team makes team accounts

Added by the developer on 2026-12-19.

- [x] The register page offers donor, driver and place only; "Blanket Run team" is not a choice
- [x] The login page still lets a team member log in
- [x] A team account is made by the team: locally by a seeded admin, on AWS by adding a user to the Cognito `coordinator` group; `docs/08-backend.md` shows the exact commands
- [x] Registering through the API with the coordinator role is refused (covered by Slice 7's sign-up check)

## Slice 10: A place pins its location and uploads a photo

Added by the developer on 2026-12-19.

- [x] Adding or claiming a place cannot be sent without a map pin, set by GPS or by placing it on the map
- [x] Adding or claiming a place cannot be sent without a photo of the place (JPEG, PNG or WebP, up to 5 MB)
- [x] The photo goes straight from the browser to S3 with a short-lived upload link from the API; the API never handles the file bytes
- [x] Only that place's member (or a coordinator) can get an upload link for it; others are refused with `FORBIDDEN`
- [x] An upload link for a file type or size outside the limits is refused with `INVALID`
- [x] Place cards, place pages and the coordinator queue show the uploaded photo; places without one keep the drawn illustration
- [x] Locally the same code runs against an S3-compatible container (Adobe S3Mock), started by `docker compose up`
- [x] The coordinator sees the pin on a map and the photo before verifying

## Slice 11: Browser tests for the whole product

Added by the developer on 2026-12-19.

- [x] `pnpm test:e2e` runs Playwright against the web app in live mode on the local Docker backend
- [x] A place registers with a pin and a photo, and the team verifies it
- [x] A donor offers items, the place accepts, and the donor sees the place's phone
- [x] A donor asks for a driver; a driver takes the pickup and marks it collected; the place marks it received and stock rises
- [x] A shelter posts a need; a driver takes the delivery, picks it up and finishes with the door code
- [x] A wrong door code shows the error under the field
- [x] Every test runs at a phone width and a desktop width

## Cross-cutting (every slice)

- [x] Existing tests in `apps/backend/tests` and `packages/domain` keep passing
- [x] `apps/backend/scripts/prove-atomic.mjs` keeps passing
- [ ] The five invariants in `docs/05-data-model.md` hold; new tests cover stock raised by a received offer
- [ ] No error response carries a stack trace, a table key or an internal id that is not already the record's id

## API shape

Indicative. All under `/api`, JSON, errors as `{ error: { code, message, fields? } }`.

```text
POST /offers                         {orgId, items: {"blanket:adult": 3, ...}, dropOffBy, phone, note?, pickupArea?}  -> 201 {offer}
GET  /offers?mine=1                  -> {offers}            donor's own
GET  /orgs/:id/offers                -> {offers}            place members, coordinators
POST /offers/:id/accept              -> {offer}
POST /offers/:id/decline             {reason}  -> {offer}
POST /offers/:id/receive             -> {offer}
POST /offers/:id/withdraw            -> {offer}
POST /offers/:id/pickup/take         -> {offer}
POST /offers/:id/pickup/collected    -> {offer}
GET  /pickups                         -> {pickups}           public open list, no donor contact
GET  /pickups/mine                    -> {pickups}           driver's own, with donor phone

GET  /threads/:thread/messages       -> {messages}          thread = review:<orgId> | offer:<offerId> | run:<claimId>
POST /threads/:thread/messages       {text}  -> 201 {message}

POST /needs                          {shelterId, kind, size, total, neededBy}  -> 201 {need}   merges into an open need
POST /needs/:id/close                -> {need}
GET  /claims?shelterId=<id>          -> {claims}            with deliveryCode, active + delivered today

Offer   {id, donorId, donorName, orgId, orgName, items, dropOffBy, note?, status,
         history: [{at, status}], declineReason?, donorPhone?, orgPhone?,
         pickup?: {area, driverId?, driverName?, collectedAt?}}
Message {id, thread, from: "coordinator"|"org"|"donor"|"driver", author, text, at}
```

`donorPhone` and `orgPhone` appear only for the viewers the rules above allow.

## Delivery order

1. **Red:** all of `tests/api/` for Slices 1 to 7, plus the CI test step. Tests fail on missing routes and wrong codes, not on crashes. One commit, pushed after confirmation.
2. **Green:** one commit per slice, in slice order, each leaving `pnpm test:api`, `pnpm --filter backend test`, lint and types passing for that slice.
3. **Refactor:** commits that change no behaviour, all tests green before and after.
4. Slice 8 last, on top of a green backend.

Commit messages follow conventional commits, the developer as author with the Claude co-author trailer.

## Out of scope

- Payments, any inventory beyond blankets and jackets, custom auth (non-goals in `docs/01-problem-and-rules.md`)
- Rate limiting, and a lockout after repeated wrong door codes (a known risk: a 4-digit code can be guessed; follow-up)
- Photo stock counting with Bedrock (`POST /stock/analyze`)
- Fetching photos for public-data places: they are a hand-written list with no image source, so they keep the drawn illustration
- WebSocket or push updates; screens refetch
- Read receipts, editing or deleting chat messages
- Paging on any list (tonight's volumes are small)
- Run thread screens in the web app (the API is in scope; the UI is not)
- A second driver handover or splitting one pickup across drivers

## Technical context

- Patterns to follow: routes in `apps/backend/src/http/router.ts` with zod `parse` at the boundary; services take an `Actor` and throw `AppError`; domain rules from `@repo/domain` (`assertCanOffer`, `nextOfferStatus`, `canSeeOfferContact`, `stockFrom`, `canReadThread`) mapped to API errors the way `orgs/service.ts` `asAppError` does; conditional writes and `transact` with `TxCancelled` for every race (the org `move` and atomic claim are the models); tests use `node:test`, `startDynamo` from `apps/backend/scripts/_dynamo.mjs` (honours `DYNAMODB_TEST_ENDPOINT`), and `createApiServer` from `src/http/server.ts` for HTTP tests.
- Key dependencies: one DynamoDB table (`docs/05-data-model.md`; add Offer and Message items and any new index there before building), `infra/lib/api-stack.ts` (HTTP API, Lambda, sweeper), `apps/web/lib/demo/store.ts` (messages and rules), `apps/web/lib/api.ts` (Slice 8).
- Every new place check accepts the `org` role acting for its own place, alongside the existing `shelter` and `point` roles, so current tests keep passing.
- Risk level: HIGH (authorization on every write, Cognito, concurrent takes and receives, stock integrity).
