# 04 · UI and design

Goal: it should look like a finished product, not a hackathon demo. Judges see the UI for three minutes. The system is Tailwind 4 tokens, GSAP and Lenis motion, and a night-blue and amber palette.

## Direction: "Cold night, warm hands"

- Calm, trustworthy, urgent but not alarming. Deep night blues for the app chrome, **warm amber** as the single accent for "needs you" and actions (blanket warmth).
- Emotional anchor: the board is a night map with glowing pins. Warm light means a need. Cool light means stock.

### Tokens (extend `packages/tailwind-config/shared-styles.css`)

| Token | Value | Use |
|---|---|---|
| `--ink` | `#272b2d` (keep) | Text |
| `--blue` | `#185b8c` (keep) | Primary surfaces, links |
| `--night` | `#0e1b2b` | Hero, app header, map |
| `--night-soft` | `#16293f` | Cards on dark |
| `--amber` | `#f2a33a` | Primary CTA, urgent need glow |
| `--amber-soft` | `#fdf0d9` | Need chips, warnings background |
| `--ok` | `#2e7d5b` | Delivered, success |
| `--danger` | `#8a3527` (keep) | Conflict, expired |

Verify contrast (AA) for amber on night and ink on amber-soft before shipping.

## Screens (build in this order)

1. **Landing: "The Run"** (`/`). A scroll-driven delivery story, see the full spec in [The Run: scroll journey](#the-run-scroll-journey) below. Ends with two buttons: **Open the board**, **Try as a volunteer**.
2. **Role picker / login** (`/login`). Big role cards: Volunteer, Shelter, Collection point. One click signs into a seeded demo user. Real Cognito login below for anyone who wants it.
3. **Live board** (`/board`) - the hero screen.
   - Left: filterable list of **needs** sorted by urgency (time left, shortfall %). Each shows shelter, items, progress bar, distance.
   - Right: **map** (Amazon Location, dark style) with warm pins for needs, cool pins for stock, claim routes as thin lines.
   - Top: live ticker "Arjun claimed 10 blankets for Seva Shelter - 12s ago". Connection dot (live / reconnecting).
   - Card actions: **Claim bundle** (opens a sheet with the suggested bundle, stepper for quantity, lease countdown preview).
4. **Claim detail** (`/claims/[id]`). Status stepper (Claimed, Picked up, Delivered), lease countdown ring, pickup point and shelter with map, buttons: Picked up, Delivered (asks for shelter code), Release. Timeline from the audit events.
5. **Log stock** (`/stock/new`). Photo drop zone -> animated "counting" state -> editable table of detected counts with confidence hints -> Save.
6. **Post a need** (`/needs/new`). Form + **Paste a message** tab that fills the form from text, fields flash as they are filled.
7. **Notifications** and **Impact** (blankets delivered, shelters served, median time to delivery, a small stream-driven chart).
8. **Conflict moment.** When a claim loses the race, a clear inline state: "Just claimed by Arjun. Here is the next best match" with a one-tap alternative. This moment must look designed because it is the demo's key beat.

## The Run: scroll journey

The landing page is one long scroll where **a bundle of blankets travels from a collection point to a shelter**, and the scroll position *is* the journey. No cards-in-a-grid sections. The page is the product explained as a delivery.

### As built

`components/run/`. Built by the rules below, with these changes:

- The city is drawn each frame on a 2D canvas, not SVG, so rooftops can lean with the camera and lamps can light the snow. No images, no 3D library. `city.ts` is the map, `scene.ts` the painting, `story.ts` the timeline: every camera move and event is a list of keys in screens scrolled.
- People, scooters, blankets, jackets and cars are modelled as rounded solids in `recipes.ts`, lit by the small renderer in `sculpt.ts`, and painted by `figures.ts`. A web worker does the modelling in the visitor's browser, so scrolling never waits and no images are downloaded.
- Scrolling is the browser's own. The scene follows it with a short glide, so there is no Lenis or ScrollTrigger here.
- Chapters: hero, the spare blanket, the shelter's need (live data), two drivers and one claim, the packing, the ride over the river, the door code, morning. The night turns to morning so the story ends on the app's white.
- The need chapter pulls up over the city, then follows the line as it draws from the community hall to the shelter door.
- Two drivers want the same bundle and one gets it. The other is sent to a school with blankets waiting and leaves full too. No one rides to a shelter empty.
- The opening has one line, and the word SCROLL painted on the road in the headlamp. No animated scroll widget. The calls to action come at the end, once the story has been told.
- Type is soft and round: Livvic for headings and all of the landing page. No serif and no handwriting faces anywhere.
- Chapter 6 (the AWS reveal) waits until the stack is live.

### Concept

A stylised night city seen from above (flat vector, dark navy, warm window lights, thin road lines). One continuous SVG road runs down the page: **Collection point -> junction -> shelter**. A small delivery marker (van or volunteer on a scooter, carrying a glowing bundle) rides the road as you scroll. The camera follows it. Text chapters fade in beside the road at each stop.

### Chapters (each about one screen of scroll, pinned)

| # | Scroll beat | What the user sees | Product point |
|---|---|---|---|
| 0 | Hero | Cold dusk, snow drifting, "Every blanket. The right shelter. Tonight." A tiny marker sits idle at the first building. Live counters tick ("42 blankets waiting"). | Pitch + live data |
| 1 | The pile | Camera pushes into the collection point. Blankets and jackets stack up, numbers count up. A photo frame snaps and counts them. | Stock from photo (Bedrock) |
| 2 | The need | Across the map a shelter window flickers on, amber pin pulses, "Seva Shelter needs 20 blankets by 9 pm". A WhatsApp-style message morphs into a clean card. | Need intake |
| 3 | The race | Two markers start toward the same bundle. Two claim lines race along the road. One snaps solid, the other dissolves and re-routes to a second shelter. A small label: "one transaction, one winner". | Atomic claim (the hard part) |
| 4 | The ride | The winning marker rides the full road; the path draws behind it as a glowing line; the lease ring depletes around the marker; a shelter-needs-change warning flashes and resolves. | Live board, lease, warnings |
| 5 | The delivery | Arrive. Shelter windows turn warm one by one, counter "20 blankets delivered", confirmation code slides in. | Delivery confirmation |
| 6 | Behind the scenes | Camera lifts; the road becomes the architecture diagram (Cognito, API, Lambda, DynamoDB, Streams, Bedrock, Step Functions) with a pulse travelling through it. | **AWS showcase for judges** |
| 7 | CTA | Open the board / Try as a volunteer. Impact numbers. | Conversion |

Chapter 6 is deliberate: the landing page itself shows the AWS depth, so judges see it even before the demo video.

### Tech

- **GSAP 3.15 + ScrollTrigger** for the timeline, **Lenis** for smooth scroll (both already in `apps/web/package.json`).
- **Road and marker:** one SVG `<path>`. Marker position from `path.getPointAtLength(progress * length)` (or GSAP MotionPathPlugin, free) driven by a single master ScrollTrigger with `scrub`. Path draw-on uses `stroke-dasharray/offset`.
- **Pinned scenes:** one `pin: true` container per chapter group; chapters are child timelines labelled on one master timeline so they can be tuned in one place.
- **Layers (parallax):** sky gradient, snow (canvas), far buildings, road + marker, near props. Move with `transform` only.
- **Art:** inline SVG illustrations (buildings, van, blankets, jackets, shelter). Draw or generate once, keep as React components in `components/run/`. No heavy video, no 3D.
- **Live numbers:** counters call the real `/board/summary` endpoint; fall back to seeded numbers if offline.
- **Component layout:** `components/run/{RunStage,Road,Marker,chapters/*,ArchitectureReveal}.tsx`, `hooks/useRunTimeline.ts`.

### Performance and safety rails

- Animate only `transform` and `opacity`; no layout thrash; one ScrollTrigger master plus few children.
- Lazy-load below-the-fold chapters; SVG sprite for repeated icons; target 60 fps on a mid phone.
- **Mobile:** the road becomes a vertical path down the page, chapters stack with the marker pinned mid-screen. Test at 390 px first.
- **`prefers-reduced-motion`:** no scrub or pin; show chapters as static illustrated sections with the same copy.
- **No-JS / slow load:** first chapter readable immediately; the CTA is always reachable (sticky "Open the board" button).
- Landing must not block the real app: it is a separate route group so the board loads its own light bundle.

### Carry the metaphor into the app

The board reuses the same visual language so the product feels like one thing: the map is the same night city, claim routes draw on like the landing road, delivered shelters light up warm, and the marker icon is the volunteer's live position/status. This is also free polish, since the assets are already made.

### Build order (UI)

1. Static art: city layers, road path, marker, 3 buildings (about 2 h).
2. Master timeline with the marker riding the path (about 1 h). This alone already looks good.
3. Chapters 0-5 one by one; each is a labelled child timeline (about 4 h).
4. Chapter 6 architecture reveal from the same SVG coordinates (about 1.5 h).
5. Mobile vertical variant + reduced-motion fallback (about 1.5 h).

Cut line if time runs short: ship chapters 0, 3, 5, 6, 7 (hero, race, delivery, AWS, CTA). Those carry the story and the judging points.

## Motion (keep it purposeful)

Use `PageMotion` and `Toast`. Add: count-up on stock numbers, pin pulse on new need, row highlight flash when a live update lands, lease ring depleting. Respect `prefers-reduced-motion`.

## Mobile first

Volunteers are on phones in the cold. Design at 390 px first: bottom `Dock` navigation, thumb-reach CTAs, large tap targets (min 44 px), board list above map with a map toggle. Playwright runs desktop and mobile.

## Content rules

Short, human, no jargon. "Claim bundle", not "Initiate allocation". Errors say what happened and what to do. No lorem ipsum, no emoji in UI chrome.

## Demo data

Seed realistic Delhi-area points and shelters (named, with coordinates), 3 volunteers, a mix of needs with different deadlines. A `pnpm seed` script resets the demo to a known good state in one command. Never demo from an empty board.
