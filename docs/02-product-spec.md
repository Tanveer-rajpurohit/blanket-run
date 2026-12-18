# 02 · Product spec

## One-line pitch

**Blanket Run is a live board that gets every donated blanket and jacket to the shelter that needs it tonight, with no double claims.**

## The moment (demo story)

Cold night. Riya, a volunteer, opens Blanket Run. The board shows a collection point with 40 blankets and 12 jackets, and three shelters with urgent needs, sorted by how cold and how short they are. She claims a bundle for Seva Shelter. At the same moment another volunteer taps the same bundle. One succeeds. The other sees "Just claimed by Arjun" and is offered the next best match. Midway, the shelter lowers its need. Riya gets a warning on her claim and an SMS/email, and the stock goes back to the board.

## Roles

| Role | Does |
|---|---|
| **Collection point** | Logs donations (by photo or manually), keeps stock accurate. |
| **Shelter** | Posts tonight's need, edits or cancels it. |
| **Volunteer** | Claims, collects, delivers, or releases a bundle. |
| **Coordinator** (stretch) | Sees the whole board, reassigns stuck claims. |

Demo mode: a **one-click role switcher** on the login screen (signs in as seeded Cognito users). Judges will not register accounts.

## Core flows (must ship)

1. **Log stock.** Collection point uploads a photo of the donation pile. Bedrock vision counts blankets and jackets, by size/kind where visible, and returns an editable draft. User confirms. Stock is written. Manual entry always works.
2. **Post a need.** Shelter says "20 adult blankets, 10 kids' jackets, by 9 pm". Structured form, plus a **paste a WhatsApp message** box that Bedrock parses into the form (deterministic regex first, model second, always editable).
3. **Smart match.** The board ranks open pickups for a volunteer: urgency, shortfall, distance (Amazon Location). Suggested bundle = stock at point A to need at shelter B.
4. **Claim (atomic).** One DynamoDB transaction: decrement stock, decrement open need, create claim with a lease. Fails cleanly if anything moved. Idempotent on retry.
5. **Deliver / release.** Volunteer marks delivered (shelter acknowledges with a short code). Release or cancel restores stock and need exactly once.
6. **Live board.** Every screen updates within about a second on any change (WebSocket push).
7. **Changed-need warning.** Need edited or cancelled after a claim: claim gets a `needs-review` flag, volunteer is notified, shelter edit never silently breaks a claim.
8. **Ghost-claim release.** Claim lease (for example 45 min) expires with no pickup: bundle returns to the board automatically and the volunteer is told. This is our differentiator.

## Differentiators (pick by time left, in this order)

1. Ghost-claim lease with automatic release (Step Functions or DynamoDB TTL).
2. WhatsApp-style message intake via Bedrock.
3. Route-aware matching and map (Amazon Location).
4. Delivery confirmation code + audit timeline per bundle (all from the DynamoDB stream).
5. Impact page: blankets delivered, shelters served, median time from need to delivery.

## Rules of the domain (so we never argue later)

- **Unit of claim = bundle**: `{pointId, shelterNeedId, items: {blanket: n, jacket: m}}`. A claim reserves stock at the point and capacity on the need together.
- Stock and need counts are integers and never negative. Enforced by DynamoDB `ConditionExpression`, not by app code.
- A claim has states: `CLAIMED -> PICKED_UP -> DELIVERED`, or `CLAIMED -> RELEASED | EXPIRED | NEEDS_REVIEW`. Terminal: `DELIVERED`, `RELEASED`, `EXPIRED`.
- Every mutation carries an `idempotencyKey` (client UUID). A repeated key returns the first result.
- Every mutation writes an event row (audit log). The UI timeline and impact page read from it.

## Success for the demo

- Two-tab race shows exactly one winner, every time, including a scripted 20-request burst.
- Board visibly updates live across two devices.
- Photo in, stock out in under 10 seconds.
- AWS console tour shows every service in [03-aws-architecture.md](03-aws-architecture.md) doing real work.
