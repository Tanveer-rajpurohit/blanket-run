# 05 · DynamoDB data model

One table, `BlanketRunTable`, on-demand billing, Streams `NEW_AND_OLD_IMAGES`, TTL attribute `ttl`. Every item has `PK`, `SK`, `type`, `rev` (integer, bumped on every write), `updatedAt`.

## Items (as built)

| Entity | PK | SK | Key attributes |
|---|---|---|---|
| Collection point | `POINT#<id>` | `META` | name, area, lat, lon. `GSI4PK=PLACE#ALL`, `GSI4SK=POINT#<id>` |
| Shelter | `SHELTER#<id>` | `META` | name, area, lat, lon. `GSI4PK=PLACE#ALL`, `GSI4SK=SHELTER#<id>` |
| Stock line | `POINT#<id>` | `STOCK#<kind>#<size>` | `qty` (available now), `reserved` (held by active claims). `GSI4PK=STOCK#ALL` |
| Need | `NEED#<id>` | `META` | shelterId, kind, size, `total`, `open`, `claimed`, `delivered`, neededBy, `status` (`OPEN`/`CANCELLED`), `closedAt` (set when the shelter stops asking; the need stays `OPEN` so its runs still arrive), `ver` (bumped only when the shelter edits), `nrev` (bumped on every write, used for optimistic concurrency). `GSI1PK=NEED#OPEN` while open |
| Claim | `CLAIM#<id>` | `META` | needId, shelterId, pointId, volunteerId, kind, size, qty, status, `prevStatus`, `leaseExpiresAt`, `deliveryCode` |
| Claim event (audit) | `CLAIM#<id>` | `EVT#<iso>#<rand>` | action, actorId, from, to |
| Idempotency | `IDEMP#<userId>#<key>` | `META` | stored result, `ttl` (24 h) |
| Offer | `OFFER#<id>` | `META` | donorId, donorName, donorPhone, orgId, orgName (denormalised), orgPhone, items (`kind:size` to qty), dropOffBy, note, `status` (`OFFERED`/`ACCEPTED`/`RECEIVED`/`DECLINED`/`WITHDRAWN`), `history` (`{at, status}`), declineReason, `pickup` (`area`, optional `at` lat/lon hidden like the donor's phone, driverId, driverName, collectedAt). `GSI2` `DONOR#<donorId>` / `<createdAt>#<id>` (donor list), `GSI3` `ORGOFFER#<orgId>` / `<createdAt>#<id>` (place list), `GSI1` `PICKUP#OPEN` / `<dropOffBy>#<id>` only while `ACCEPTED` with a pickup area and no driver, `GSI4` `DRIVER#<driverId>` / `<createdAt>#<id>` once a driver takes it |
| Message | `THREAD#<thread>` | `MSG#<iso>#<rand8>` | author, speaker, text. No index; query by PK, ascending |
| Open-need lock | `OPENNEED#<shelterId>#<kind>#<size>` | `META` | needId. Held while that need is open so a second post merges into it |
| Place photo | `ORG#<id>` | `META` | `photoKey` on the organisation item: the S3 object under `orgs/<id>/`. The file lives in S3; reads get a signed link |
| Membership | `USER#<sub>` | `META` | placeId, role |
| Claim (added keys) | `CLAIM#<id>` | `META` | `GSI1` `SHELTERCLAIM#<shelterId>` / `<createdAt>#<id>` (claims at a shelter) |
| Later (Stage 2-3) | `CONN#<id>`, `RL#...` | | WebSocket connections, rate limits |

A donor's offer received by a shelter that is not a drop point adds `min(qty, open)` to `delivered` in the same transaction as `ACCEPTED -> RECEIVED`, and creates no stock.

Need invariant: `open = max(0, total - claimed - delivered)`. A closed need also keeps `total = claimed + delivered`, so a run given back never reopens it. `claim` only needs the cheap condition `open >= n`; release, deliver and shelter edits recompute `open` from a read and write it back with `nrev = :seen`, retrying on conflict.

## GSIs (as built)

| Index | Keys | Serves |
|---|---|---|
| `GSI1` open needs | `GSI1PK = NEED#OPEN`, `GSI1SK = <neededBy>#<id>` | Board list, earliest deadline first |
| `GSI2` claims by volunteer | `GSI2PK = VOL#<id>`, `GSI2SK = <status>#<createdAt>` | My claims |
| `GSI3` claims by status + lease | `GSI3PK = CLAIM#<status>`, `GSI3SK = leaseExpiresAt` | Lease sweeper (`CLAIM#CLAIMED`, `SK <= now`) |
| `GSI4` overloaded | `STOCK#ALL`, `PLACE#ALL`, or `NEEDCLAIM#<needId>` (SK = claim id) | Stock board, places, claims on a need |

## Operations

| Operation | Implementation |
|---|---|
| `GET /board` | Query GSI1 (open needs) + GSI4 (stock) + `BatchGet` points/shelters. Cache in Lambda memory for under 1 s only. |
| `POST /claims` | The atomic transaction in [03-aws-architecture.md](03-aws-architecture.md). Returns the claim or a typed conflict. |
| `POST /claims/{id}/pickup` | Conditional update `status = CLAIMED -> PICKED_UP`. |
| `POST /claims/{id}/deliver` | Transaction: claim `PICKED_UP -> DELIVERED` (code must match), stock `reserved -= n`, need `claimed -= n, delivered += n`, event. |
| `POST /claims/{id}/release` | Transaction: claim `CLAIMED|PICKED_UP|NEEDS_REVIEW -> RELEASED`, stock `+n`, need `open + n`. |
| Lease expiry | A scheduled `sweeper` Lambda (every minute) queries GSI3 and releases with reason `EXPIRED` (idempotent, only if still `CLAIMED` and past lease). Step Functions per-claim timers are an optional later upgrade. |
| `PATCH /needs/{id}` | Transaction: update need; for every active claim on it, set `NEEDS_REVIEW` (if the new `open` cannot cover reserved quantity). Stream fires the notification. |
| `POST /stock/analyze` | Photo to Bedrock to editable counts. Nothing is saved until the user confirms. |

## Invariants (tests must assert these)

1. `qty >= 0` and `open >= 0` always, under any concurrency.
2. Sum of active claim quantities per stock line equals `reserved`.
3. A claim reaches a terminal state at most once and returns stock at most once.
4. Same `idempotencyKey` returns the same result and changes nothing twice.
5. Editing a need never leaves a `CLAIMED` claim that exceeds the need.

## Testing

Unit and integration tests run against **DynamoDB Local** (Docker) or a throwaway real table. `scripts/prove-atomic.mjs` fires 20 parallel claims and prints a pass/fail table. Keep this script working at all times; it is also a demo asset.
