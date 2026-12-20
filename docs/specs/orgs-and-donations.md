# Spec: Organisations, verification and donations

## Overview

Anyone can see the map without an account. Organisations (NGOs, shelters, gurudwaras, RWA halls, college drop boxes) hold and receive items. Only organisations **verified by Blanket Run** can take donation requests, post needs, receive volunteer runs or see contact details. Unverified places still appear on the map for walk-in donations, with no in-app contact. A verified donation follows a request, accept, hand over, confirm flow, and confirmed handovers are what raise stock.

### Two checks, two owners

| Check | Proves | Owner |
|---|---|---|
| Account (Cognito email or phone code) | The person controls this email or phone | AWS Cognito |
| Organisation (manual review) | This is a real NGO or shelter | Blanket Run coordinator |

Review evidence: NGO Darpan ID, registration certificate photo (private S3), call-back to the publicly listed phone, optional volunteer site visit. Review happens in the coordinator's verification queue with a chat thread per organisation.

### One organisation, two switches

- `takesDonations`: it is a drop point. Gifts it receives become stock.
- `housesPeople`: it can post needs. Once verified, donors can also offer to it directly; a received gift reduces its open need.

A place can have both. NGO to NGO giving is a volunteer run from an organisation with stock to an organisation with a need.

### Organisation status

```text
public data ──> UNCLAIMED ──claim──> PENDING ──approve──> VERIFIED
signup ─────────────────────────────> PENDING ──reject───> REJECTED ──resubmit──> PENDING
```

### Donation offer status

```text
OFFERED ──accept──> ACCEPTED ──receive──> RECEIVED (stock goes up)
   │                   │
   ├──decline──> DECLINED
   └──withdraw──> WITHDRAWN <──withdraw──┘
```

## Slice 1: Verification state machine (shared, `packages/domain`)

- [x] An organisation member can claim an unclaimed listing, which becomes pending
- [x] A coordinator can approve a pending organisation, which becomes verified
- [x] A coordinator can reject a pending organisation, which becomes rejected
- [x] An organisation member can resubmit a rejected organisation, which becomes pending
- [x] Only a coordinator can approve or reject
- [x] A verified or pending listing cannot be claimed again
- [x] An organisation member can only act on their own organisation
- [x] Every refused change explains why in plain words

## Slice 2: What an organisation can do (shared, `packages/domain`)

- [x] Only a verified organisation that takes donations can receive donation requests
- [x] Only a verified organisation that houses people can post needs
- [x] Only a verified organisation can receive volunteer runs
- [x] A donor sees "request" for a verified drop point
- [x] A donor sees "walk-in" for an unclaimed, pending or rejected drop point
- [x] A donor sees "none" for a place that does not take donations
- [x] Contact details are never shown for an unverified organisation

## Slice 3: Donation offers (shared, `packages/domain`)

- [x] A donor can offer items to a verified drop point
- [x] Offering to an unverified drop point is refused with "walk in instead"
- [x] Only the receiving organisation can accept or decline an offer
- [x] Only the receiving organisation can mark an accepted offer received
- [x] An offer cannot be received before it is accepted
- [x] The donor can withdraw an offer until it is received
- [x] Received, declined and withdrawn offers cannot change again
- [x] Contact details are shared only after the offer is accepted
- [x] Contact details are visible only to the donor and the receiving organisation
- [x] Only a received offer adds to stock
- [x] A walk-in self-log never adds to stock

## Slice 4: Coordinator chat and queue (shared, `packages/domain`)

- [x] The verification queue lists pending organisations, oldest first
- [x] A chat thread can be read by the coordinator and members of that organisation only

## Slices 5+ (backend and frontend, later)

- Backend: Organisation items, Cognito groups `org-pending` / `org-verified`, endpoints for claim, signup, approve, reject, offers, chat; every write uses the shared rules above and DynamoDB conditions so two coordinators approving at once change status once.
- Frontend: grey "not verified" pins with walk-in card, signup and claim forms, donation offer flow, coordinator queue with chat.

## Out of scope

- Automatic Darpan lookup (manual check by the coordinator)
- Money donations, tax receipts
- Donor accounts beyond Cognito sign-in for offers and history
- Real-time typing indicators, read receipts, attachments in chat (photos of documents go through the signup form)

## Technical context

- Pure functions in `packages/domain/src/orgs.ts`, tested with `node --test`
- The backend must call these rules and also enforce them with DynamoDB `ConditionExpression` (shared rules are the readable contract; conditions are the guarantee under concurrency)
- Risk: HIGH (trust and contact privacy)
