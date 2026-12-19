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

- `takesDonations`: it is a drop point.
- `housesPeople`: it can post needs.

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

- [ ] An organisation member can claim an unclaimed listing, which becomes pending
- [ ] A coordinator can approve a pending organisation, which becomes verified
- [ ] A coordinator can reject a pending organisation, which becomes rejected
- [ ] An organisation member can resubmit a rejected organisation, which becomes pending
- [ ] Only a coordinator can approve or reject
- [ ] A verified or pending listing cannot be claimed again
- [ ] An organisation member can only act on their own organisation
- [ ] Every refused change explains why in plain words

## Slice 2: What an organisation can do (shared, `packages/domain`)

- [ ] Only a verified organisation that takes donations can receive donation requests
- [ ] Only a verified organisation that houses people can post needs
- [ ] Only a verified organisation can receive volunteer runs
- [ ] A donor sees "request" for a verified drop point
- [ ] A donor sees "walk-in" for an unclaimed, pending or rejected drop point
- [ ] A donor sees "none" for a place that does not take donations
- [ ] Contact details are never shown for an unverified organisation

## Slice 3: Donation offers (shared, `packages/domain`)

- [ ] A donor can offer items to a verified drop point
- [ ] Offering to an unverified drop point is refused with "walk in instead"
- [ ] Only the receiving organisation can accept or decline an offer
- [ ] Only the receiving organisation can mark an accepted offer received
- [ ] An offer cannot be received before it is accepted
- [ ] The donor can withdraw an offer until it is received
- [ ] Received, declined and withdrawn offers cannot change again
- [ ] Contact details are shared only after the offer is accepted
- [ ] Contact details are visible only to the donor and the receiving organisation
- [ ] Only a received offer adds to stock
- [ ] A walk-in self-log never adds to stock

## Slice 4: Coordinator chat and queue (shared, `packages/domain`)

- [ ] The verification queue lists pending organisations, oldest first
- [ ] A chat thread can be read by the coordinator and members of that organisation only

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
