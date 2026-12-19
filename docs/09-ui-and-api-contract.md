# 09 · UI screens and the API they need

The web app is finished on the UI side. Every screen runs today on a client store
(`apps/web/lib/demo/store.ts`) that applies the same `@repo/domain` rules as the
backend, so the demo refuses exactly what the API will refuse. Wiring the backend
means replacing one store action at a time with an API call. Screens do not change.

## Run it

```bash
pnpm install
pnpm --filter web dev        # http://localhost:3001, no backend needed
```

Sign in from the top right. Each role is one tap:

| Pick | You are | Lands on |
|---|---|---|
| I want to give | donor "Asha Verma" | `/` places, then `/me` |
| I can deliver | volunteer "Ravi Kumar" | `/board` |
| I run a shelter or drop point | Seva Night Shelter (verified, takes donations and shelters people) | `/org` |
| I'm on the Blanket Run team | coordinator | `/admin` |
| "Add it here" link | a new organisation with no place yet | `/orgs/new` |

State lives in `localStorage` under `blanket-run-demo`. To start fresh, clear it in
DevTools (Application tab), or call `useDemo.getState().reset()`.

## Screens

| Route | File | Who | What it does |
|---|---|---|---|
| `/` | `components/places/Places.tsx` | anyone | **Main screen.** Item tiles (what's needed tonight), search, filter drawer, grid of place cards with illustrations |
| `/places/[id]` | `components/places/PlaceDetail.tsx` | anyone | One place: what it's short of, what's ready, how to give, directions, nearby places |
| `/map` | `components/atlas/WinterMap.tsx` | anyone | Optional map view behind the "Map view" button. `?place=id` opens one place |
| `/login` | `components/auth/AuthForms.tsx` (`LoginForm`) | anyone | Step 1: pick who you are (donor, driver, place, team). Step 2: email and password. Any valid email and 8+ character password signs in until Cognito is wired |
| `/register` | same (`RegisterForm`) | anyone | Same two steps plus name. A new place account goes on to `/orgs/new` |
| `/give/[id]` | `components/screens/Give.tsx` | donor | Offer items to a checked place. Tick "Send a driver" and give an area to ask for a pickup. Walk-in card for unchecked places |
| `/me` | `components/screens/MyOffers.tsx` | donor | My offers, status, place phone after it says yes, the offer chat, withdraw |
| `/board` | `components/screens/RunsBoard.tsx` | anyone sees, driver claims | Pickups from donors (take one), then open needs by urgency: pick a drop point, claim a quantity |
| `/me/runs` | `components/screens/MyRuns.tsx` | driver | Pickups taken (donor phone, collected, three-way chat), runs: picked up, enter the shelter's 4-digit code, release |
| `/org` | `components/screens/OrgDashboard.tsx` | org | Under review: details and chat. Checked: offers, arriving runs with the code, needs, stock |
| `/orgs/new` | `components/screens/OrgForm.tsx` | org | Register a new place |
| `/orgs/claim/[id]` | same | org | Take over a place listed from public data |
| `/admin` | `components/screens/ReviewQueue.tsx` | coordinator | Waiting places, chat, verify or send back |

The list is the main way in; the map is optional and reads the same data.
Both use `GET /atlas` through one TanStack Query key (`["atlas"]`), so they never disagree.

Shared pieces: `components/app/AppShell.tsx` (header, nav, role gate, snowfall),
`components/art/Art.tsx` (place and item illustrations, drawn in code and seeded by id),
`components/places/FilterPanel.tsx` (filter drawer), `lib/places.ts` (filter, sort, card wording),
`components/app/ui.tsx` (item icons, stepper, status chip, panels),
`components/app/Thread.tsx` (any chat thread), `components/app/OfferChat.tsx` (donor, place and driver on one offer),
`components/app/Pickups.tsx` (pickup cards), `components/auth/` (login and register), `lib/demo/labels.ts` (status words).

### Roles and the driver

The UI says **driver** for the `volunteer` role; the API role name stays `volunteer`.
A driver does two kinds of work: a **run** (claim stock at a drop point, carry it to a shelter;
the atomic claim) and a **pickup** (collect from a donor who can't travel, take it to the place
that accepted the offer).

### Chat threads

One message list, keyed by `thread`:

| Thread | Who reads and writes |
|---|---|
| `review:<orgId>` | that place, coordinators |
| `offer:<offerId>` | the donor, the place, the driver once one takes the pickup, coordinators. Opens after the place accepts |
| `run:<claimId>` | the driver, the pickup point, the shelter, coordinators (store rule ready, no screen yet) |

`canPost` in `lib/demo/store.ts` is the rule; the API should check the same thing.

## Store action to API endpoint

Every action throws a `RuleError` with a message that is safe to show. The API
should return that same message in its error body; the screens show it as a toast.

| Store action | Endpoint | Exists? |
|---|---|---|
| places list, detail, map (`lib/atlas.ts`) | `GET /atlas` | yes |
| `signIn` | Cognito hosted UI or email code, then `Authorization: Bearer` | no, Stage 2 |
| `createOffer` | `POST /offers {orgId, items, dropOffBy, phone, note?, pickupArea?}` | **no** |
| `takePickup(offerId)` | `POST /offers/:id/pickup/take` (conditional write: only if no driver yet, same pattern as the claim) | **no** |
| `markCollected(offerId)` | `POST /offers/:id/pickup/collected` (driver on that pickup only) | **no** |
| pickups list (`/board`, `/me/runs`) | `GET /pickups?open=1`, `GET /pickups?mine=1` | **no** |
| `moveOffer(id, action)` | `POST /offers/:id/{accept,decline,receive,withdraw}` | **no** |
| list offers (`/me`, `/org`) | `GET /offers?mine=1`, `GET /orgs/:id/offers` | **no** |
| `signupOrg` | `POST /orgs` | yes |
| `claimListing` | `POST /orgs/:id/claim` | yes |
| `reviewOrg` | `POST /orgs/:id/{approve,reject}` | yes |
| `resubmitOrg` | `POST /orgs/:id/resubmit` | yes |
| queue (`/admin`) | `GET /orgs/queue` | yes |
| `sendMessage(thread, text)` | `GET/POST /threads/:thread/messages` (thread = `review:…`, `offer:…`, `run:…`) | **no** |
| `postNeed` | `POST /needs` | yes, needs role `org` mapped to its shelter |
| `adjustStock` | `POST /stock` | yes, same mapping for `org` |
| `claimRun` | `POST /claims {needId, pointId, qty, idempotencyKey}` | yes (the atomic claim) |
| `pickup` / `deliver` / `releaseRun` | `POST /claims/:id/{pickup,deliver,release}` | yes |
| arriving runs with code (`/org`) | `GET /claims?shelterId=` returning `deliveryCode` to that shelter only | check |

Rules the API must keep (already in `@repo/domain`, tested):

- Only checked (`VERIFIED`) places get offers or post needs. Others are walk-in only (`donateMode`).
- Phone numbers are shared only after an offer is accepted (`canSeeOfferContact`).
- Received offers add to stock; self-reported walk-ins do not (`stockFrom`).
- Only the place and coordinators read a review thread (`canReadThread`); offer and run threads follow `canPost`.
- A pickup has one driver. Taking it must be a conditional write so two drivers can't both take it.

## Swapping one action

```ts
// lib/demo/store.ts, before: local rule check and state change
createOffer: (input) => { ... }
// after: a TanStack Query mutation in the screen, or keep the store as a cache:
const offer = await apiPost<Offer>("/offers", input);
```

`lib/api.ts` already has `apiGet`, `apiPost`, `apiPatch` and `isMockMode()`.
Mock mode stays on until `NEXT_PUBLIC_USE_MOCK=false` and `NEXT_PUBLIC_API_URL` is set.

## Map tiles

Local runs use OpenFreeMap (no key). Production sets
`NEXT_PUBLIC_MAP_STYLE_URL` to an Amazon Location Service style:
`https://maps.geo.ap-south-1.amazonaws.com/v2/styles/Monochrome/descriptor?key=KEY&color-scheme=Light`.
`lib/frost-style.ts` repaints any style in the ice palette.

## Look and feel

- White page, one ice blue (`--ice`) for actions and links, orange (`--ember`) only for what's short tonight.
- Type: Figtree for text, Funnel Display for headings, Geist Mono for codes and small labels (all SIL Open Font License), loaded with `next/font`.
- Snowfall: `components/app/Snowfall.tsx`, mounted once in the root layout (hidden on `/map`, `/login`, `/register`).
  A WebGL point field behind the content (position computed in the vertex shader, one draw call),
  near flakes on a 2D canvas, and a drift along the bottom edge drawn by a fragment shader from a
  height map. Flakes raise the drift; moving the pointer through it ploughs the snow aside.
  Reduced motion: a still drift only. Paused when the tab is hidden.
- Illustrations: each place gets a shelter or drop-point scene drawn in code; lit windows mean open, a warm glow means short tonight, pale means not checked yet. Role cards on login use the same style.
- Photos: only on the login and register side panel (`public/images/auth/`), all CC0.

## Credits

| What | Licence |
|---|---|
| Figtree, Funnel Display, Geist Mono | SIL Open Font License 1.1 |
| Login photos in `public/images/auth/` (lamps in snow, mug and knit cap, knitted winter wear, blanket on chair, warming hands, tea on blanket) | CC0 1.0, rawpixel public-domain collection, found through Openverse |
| MapLibre GL JS | BSD-3-Clause |
| OpenFreeMap tiles, OpenMapTiles schema | © OpenMapTiles, data © OpenStreetMap contributors (ODbL) |
