# 09 · UI screens and the API they need

Screens call one store, `apps/web/lib/demo/store.ts`. It has two sets of actions with the same names:

- **Live mode** (`lib/live.ts`): each action is one API call, then a reload. Data comes only from the API; the browser keeps just the login, under `blanket-run-live`.
- **Mock mode** (the default for `pnpm dev`): a demo in the browser that applies the same `@repo/domain` rules, so it refuses what the API refuses.

Live mode needs these at build time:

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_USE_MOCK` | `false` |
| `NEXT_PUBLIC_API_URL` | the API, ending in `/api` |
| `NEXT_PUBLIC_AUTH_MODE` | `cognito`, or `demo` for a local API |
| `NEXT_PUBLIC_COGNITO_CLIENT_ID`, `NEXT_PUBLIC_AWS_REGION` | from the deploy output, for `cognito` |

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

In mock mode, state lives in `localStorage` under `blanket-run-demo`. To start fresh, clear it in
DevTools (Application tab), or call `useDemo.getState().reset()`.

## Screens

| Route | File | Who | What it does |
|---|---|---|---|
| `/` | `components/run/Landing.tsx` | anyone | The scroll story: a scooter seen from above carries blankets from a drop point to a night shelter. Links into the three ways to join |
| `/places` | `components/places/Places.tsx` | anyone | **Main screen.** Item tiles (what's needed tonight), search, filter drawer, grid of place cards. A location bar (GPS or any Delhi NCR area) sorts by distance, adds a radius filter (5 to 100 km) and an "Around you" row of three suggestions |
| `/places/[id]` | `components/places/PlaceDetail.tsx` | anyone | One place: what it's short of, what's ready, how to give, directions, nearby places |
| `/map` | `components/atlas/WinterMap.tsx` | anyone | Optional map view behind the "Map view" button. `?place=id` opens one place. "Places near here" saves the map centre as your location and returns to the list |
| `/login` | `components/auth/AuthForms.tsx` (`LoginForm`) | anyone | Step 1: pick who you are (donor, driver, place, team). Step 2: email and password. Any valid email and 8+ character password signs in until Cognito is wired |
| `/register` | same (`RegisterForm`) | anyone | Same two steps plus name. A new place account goes on to `/orgs/new` |
| `/give/[id]` | `components/screens/Give.tsx` | donor | Offer items to a verified place. Tick "Send a driver" and give an area to ask for a pickup. The success steps follow the choice (drop off or driver pickup). Walk-in card for unverified places |
| `/me` | `components/screens/MyOffers.tsx` | donor | My offers with the pickup stage (looking for a driver, Ravi is collecting, on the way), the place phone after it says yes, the decline reason, the offer chat, withdraw |
| `/board` | `components/screens/RunsBoard.tsx` | anyone sees, driver takes | "Deliveries tonight". Pickups from donors first, then open needs by urgency. Each card proposes the nearest drop point and the most you can take: one "Take N" button, with "Change" for another drop point or a smaller count |
| `/me/runs` | `components/screens/MyRuns.tsx` | driver | "My deliveries". Pickups taken (donor phone, collected, three-way chat). Each run is three steps (pick up, take it there, door code) with directions links; a wrong code shows under the field |
| `/org` | `components/screens/OrgDashboard.tsx` | org | Under review: details and chat. Verified: a column in the order a manager acts: **Needs your answer** (offers, accept or decline with a reason), **On the way** (runs with the door code, accepted offers and pickups by stage), **Arrived tonight**. Beside it: **Needed tonight** (posted needs with progress, Close, and a 3-step "Ask for more items": item, how many, by when) and **Stock here** |
| `/orgs/new` | `components/screens/OrgForm.tsx` | org | Register a new place |
| `/orgs/claim/[id]` | same | org | Take over a place listed from public data |
| `/admin` | `components/screens/ReviewQueue.tsx` | coordinator | Waiting places, chat, verify or send back |

The list is the main way in; the map is optional and reads the same data.
Both use `GET /atlas` through one TanStack Query key (`["atlas"]`), so they never disagree.

Shared pieces: `components/app/AppShell.tsx` (header, nav, role gate, snowfall),
`components/art/Art.tsx` (item and role photos; place photos live in `components/places/PlacePicture.tsx`),
`components/places/FilterPanel.tsx` (filter drawer), `lib/places.ts` (filter, sort, card wording),
`components/app/ui.tsx` (item icons, stepper, status chip, panels),
`components/app/Thread.tsx` (any chat thread), `components/app/OfferChat.tsx` (donor, place and driver on one offer),
`components/app/Pickups.tsx` (pickup cards), `components/auth/` (login and register), `lib/demo/labels.ts` (status words, `offerStage`),
`components/places/NearYou.tsx` and `AreaSearch.tsx` (location bar, area combobox), `lib/where.ts` (saved location, radii), `lib/areas.ts` (Delhi NCR areas),
`lib/warm.ts` (the snow pause).

The avatar menu has **View the demo as**: one click switches between donor, driver, shelter and team, for judges and testers.
It shows only in mock mode.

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

Every refusal carries a message that is safe to show; the screens show it as it is.

| Store action | Endpoint |
|---|---|
| places list, detail, map (`lib/atlas.ts`) | `GET /atlas` |
| `logIn`, `register` (`lib/auth.ts`) | Cognito `InitiateAuth`, `SignUp`, then `GET /session` |
| `createOffer` | `POST /offers {orgId, items, dropOffBy, phone, note?, pickupArea?}` |
| `moveOffer(id, action, reason?)` | `POST /offers/:id/{accept,decline,receive,withdraw}`; decline takes `{reason}` and the donor sees it |
| list offers (`/me`, `/org`) | `GET /offers`, `GET /orgs/:id/offers` |
| `takePickup`, `markCollected` | `POST /offers/:id/pickup/{take,collected}` |
| pickups list (`/board`, `/me/runs`) | `GET /pickups` (public), `GET /pickups/mine` (driver) |
| `signupOrg`, `claimListing` | `POST /orgs`, `POST /orgs/:id/claim`; both need `lat` and `lon` |
| `setPhoto` | `POST /orgs/:id/photo/upload-url`, a `PUT` straight to S3, then `POST /orgs/:id/photo` |
| `reviewOrg`, `resubmitOrg` | `POST /orgs/:id/{approve,reject,resubmit}` |
| own place (`/org`), queue (`/admin`) | `GET /orgs/:id`, `GET /orgs/queue` |
| `loadThread`, `sendMessage` | `GET` and `POST /threads/:thread/messages` |
| `postNeed`, `closeNeed` | `POST /needs` (a second post for the same item adds to it), `POST /needs/:id/close` |
| `adjustStock` | `POST /stock` |
| `claimRun` | `POST /claims {needId, pointId, qty, idempotencyKey}` (the atomic claim) |
| `pickup`, `deliver`, `releaseRun`, `acknowledgeRun` | `POST /claims/:id/{pickup,deliver,release,ack}` |
| runs (`/me/runs`, `/org`) | `GET /claims`, `GET /claims?shelterId=` (with door codes, for that shelter only) |

Rules the API must keep (already in `@repo/domain`, tested):

- Only checked (`VERIFIED`) places get offers or post needs. Others are walk-in only (`donateMode`).
- Phone numbers are shared only after an offer is accepted (`canSeeOfferContact`).
- Received offers add to stock; self-reported walk-ins do not (`stockFrom`).
- Only the place and coordinators read a review thread (`canReadThread`); offer and run threads follow `canPost`.
- A pickup has one driver. Taking it must be a conditional write so two drivers can't both take it.

## Location

The list never asks for a location up front. The user taps **Use my location** (browser GPS, the
label becomes the nearest known area) or types any area into the combobox (`lib/areas.ts`, about 85
Delhi NCR localities with coordinates). The map's **Places near here** uses the map centre. The choice
is saved in `localStorage` (`blanket-run-where`) and never sent anywhere; distances are computed in
the browser with `distanceKm` from `@repo/domain`.

Production can swap the area list for Amazon Location Service place search
(`SearchPlaceIndexForSuggestions` biased to Delhi NCR) without changing the bar.

## The snow pause

When someone donates, takes a delivery, takes a pickup, or finishes a delivery, the snow eases to a
stop for about four seconds, a line says what just happened, and the snow resumes. It's
`hushSnow(message)` in `lib/warm.ts`: a DOM event the snowfall listens to, so any screen can call it.
Reduced motion skips the animation but still shows the line.

## Map tiles

Local runs use OpenFreeMap (no key). Production sets
`NEXT_PUBLIC_MAP_STYLE_URL` to an Amazon Location Service style:
`https://maps.geo.ap-south-1.amazonaws.com/v2/styles/Monochrome/descriptor?key=KEY&color-scheme=Light`.
`lib/frost-style.ts` repaints any style in the ice palette.

## Look and feel

- White page, one ice blue (`--ice`) for actions and links, honey amber (`--ember`, #8f5a12) only for what's short tonight and offers waiting for an answer. Red (`--rust`) only for errors.
- Type: Figtree for text, Livvic for headings, Geist Mono for codes and small labels (all SIL Open Font License), loaded with `next/font`.
- Snowfall: `components/app/Snowfall.tsx`, mounted once in the root layout (hidden on `/map`, `/login`, `/register`).
  A WebGL point field behind the content (position computed in the vertex shader, one draw call),
  near flakes on a 2D canvas, and, behind the content, a drift along the bottom edge drawn by a fragment shader from a
  height map. Flakes raise the drift; moving the pointer through it ploughs the snow aside.
  Reduced motion: a still drift only. Paused when the tab is hidden.
- Places: shelters first on a night band, drop points after it on a pale wool band, so the two never read as one list. `/give` lists only the places that take offers.
- Location: distances and the "within N km" choices appear only once the visitor shares a location or picks an area (`lib/where.ts`). They are measured from that spot, never from the map centre.
- Place photos: a place's own photo, or a stock photo picked in `lib/place-photos.ts`. The place page says when it is a stock photo, and the review queue never shows one. Role cards on login are drawn in code.
- Photos (`public/images/auth/`, all CC0): the login and register panel, the home "Add your place" band, the give success screen, and empty states.

## Credits

| What | Licence |
|---|---|
| Figtree, Livvic, Geist Mono | SIL Open Font License 1.1 |
| Login photos in `public/images/auth/` (lamps in snow, mug and knit cap, knitted winter wear, blanket on chair, warming hands, tea on blanket) | CC0 1.0, rawpixel public-domain collection, found through Openverse |
| Place photos in `public/images/places/` (Pexels photo ids 18667509, 15828296, 38936032, 13924516, 12440893, 23232407, 6995179, 35285968, 14641420, 34955548) | Pexels License |
| Jacket photos in `public/images/items/` (Pexels photo ids 16170, 35675691) | Pexels License |
| MapLibre GL JS | BSD-3-Clause |
| OpenFreeMap tiles, OpenMapTiles schema | © OpenMapTiles, data © OpenStreetMap contributors (ODbL) |
| GSAP (landing story scroll) | GSAP Standard License, free for commercial use |
| Next.js, React, Tailwind CSS, TanStack Query, Zustand, Zod | MIT |
| AWS SDK for JavaScript v3, AWS CDK | Apache-2.0 |
| Playwright (browser tests) | Apache-2.0 |
| Adobe S3Mock (local S3 in Docker) | Apache-2.0 |
| DynamoDB Local (local DynamoDB in Docker) | Amazon DynamoDB Local license |
