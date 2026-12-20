---
version: 1
name: Blanket Run
description: A hand-inked winter atlas of the city, where every warm mark is someone waiting for a blanket.
colors:
  frost: "#EEF2F4"        # page ground, cool snow paper
  frostRaised: "#F8FAFB"  # sheets, panels
  ink: "#14212B"          # text, map ink, run-mode ground
  inkMuted: "#4A5A66"     # secondary text
  inkFaint: "#7D8E99"     # hairlines, disabled, large text only
  line: "#C9D3D9"         # 1px rules
  ember: "#8F5A12"        # honey amber: only "short tonight" counts and badges (was #B23E12, read as an error)
  emberSoft: "#E8C58F"    # ember on ink (run mode)
  glacier: "#2B6584"      # stock / supply (cool), never for actions
  moss: "#2E6B4F"         # delivered, verified
  rust: "#8A2B1E"         # conflict, expired, errors
  snowOnInk: "#AFC0CB"    # secondary text on ink
typography:
  display: { fontFamily: "Livvic", fontSize: "36px-60px", fontWeight: 500, lineHeight: 1.08, letterSpacing: "-0.025em" }
  mapLabel: { fontFamily: "Figtree", fontSize: "13px-14px", fontWeight: 500 }
  heading: { fontFamily: "Livvic", fontSize: "20px-28px", fontWeight: 400, lineHeight: 1.2, letterSpacing: "-0.015em" }
  body: { fontFamily: "Figtree", fontSize: "16px", fontWeight: 400, lineHeight: 1.55 }
  small: { fontFamily: "Figtree", fontSize: "14px", fontWeight: 400, lineHeight: 1.45 }
  figure: { fontFamily: "Figtree", fontSize: "24px-40px", fontWeight: 500, lineHeight: 1, fontFeature: "tnum" }
  code: { fontFamily: "Geist Mono", fontSize: "20px", fontWeight: 500, letterSpacing: "0.2em" }
spacing: { base: 4, scale: [4, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192] }
rounded: { sm: "4px", md: "12px", lg: "20px", full: "9999px" }
components:
  buttonPrimary: { bg: "{colors.ember}", fg: "{colors.frostRaised}", radius: "{rounded.md}", minHeight: "52px" }
  buttonSecondary: { bg: "transparent", fg: "{colors.ink}", border: "1px {colors.ink}", radius: "{rounded.md}", minHeight: "48px" }
  sheet: { bg: "{colors.frostRaised}", border: "1px {colors.line}", radius: "{rounded.lg} {rounded.lg} 0 0" }
  focusRing: { outline: "2px {colors.ember}", offset: "3px" }
---

# Blanket Run design system

Direction in one line: **a hand-inked winter atlas of the city, where every warm mark is someone waiting for a blanket.**

Decided 2026-12-19. This file replaces the colour and type in `docs/04-ui-design.md` (night blue + amber, Inter + Space Grotesk). The screen list, flows and mobile rules in `docs/04-ui-design.md` still hold.

## Overview

Every team got the same brief, so most boards will be dark dashboards with glowing pins. Blanket Run looks like a printed winter survey map: cool snow paper, deep winter ink, place names lettered like an old atlas, and one warm colour, ember, for anything that needs a person to act. Cold is the ground; warmth is the signal. The map is the product, not a widget beside it.

### Three ideas (step 5 of the method)

| | Idea | Signature move | Verdict |
|---|---|---|---|
| OBVIOUS | "Cold night" dashboard | Navy ground, snowflake icons, glowing amber pins, frosted glass cards | Rejected baseline. Every team's first picture; glass and glow are banned. |
| A | **Frost Atlas** (vernacular: survey maps) | Hand-inked SVG map plates (region, city, district) on snow paper, atlas lettering, routes drawn as dotted ink | **Chosen.** Passes the subject test (winter + city + routes exist only here), the swap test (a food bank app would need a different world), the squint test (the ember marks on pale paper). |
| B | Thermal (material: heat cameras) | Need shown as a thermal heat map, blue to red | Lost: turns into a gradient field with glow, hard to read outdoors, colour carries meaning alone. |
| C | Relief ledger (vernacular: camp chalkboards) | Chalk on slate, handwritten counts | Lost: dark and textured everywhere, low contrast in sunlight, novelty wears off after one screen. |

### References and the moves borrowed

- `painted-hills-mark.png`: one painted world as the brand; a calm sky band holds the text; tiny figures give scale. We borrow the calm band and the scale cue (a small volunteer figure on the route), not the gouache.
- `painted-coast-footer.png`: the world dissolves into the plain UI below it. The landing map plate fades into the frost ground, and the app below is quiet.
- Overdot (`D:/coding/overdot-sha1/DESIGN.md`): frame inset, small corner chrome, one statement per view, measured contrast, dated decisions.

## Colors

**Live tokens:** `packages/tailwind-config/shared-styles.css` is the source of truth; the frontmatter above records the first direction. Since 2026-12-20 the primary accent (`--ice`) is night blue `#1d3a6e` (11.15:1 on white, 9.50 on its tint `#e8edf6`), with press `#142a52`, so the app matches the landing's sky.

One ground (frost) covers 80% of every public screen. Ink is the second ground only in **run mode** (an active claim, used at night outdoors), the single deliberate contrast band.

| Pair | Ratio | Use |
|---|---|---|
| ink on frost | 14.54 | text |
| inkMuted on frost | 6.33 | secondary text |
| ember on frost | 5.19 | need counts, links |
| frostRaised on ember | 5.59 | primary button label |
| glacier on frost | 5.65 | stock counts |
| moss on frost | 5.59 | delivered, verified |
| rust on frost | 7.62 | conflict, errors |
| emberSoft on ink | 8.93 | run mode accent |
| snowOnInk on ink | 8.75 | run mode secondary |
| inkFaint on frost | 3.01 | hairlines and 24px+ text only |

Rules: ember means "a person is needed here" or "the main action". Glacier means supply. Colour is never the only signal: needs carry a count and a word, verified places carry the word "Verified". `::selection` is ember on frostRaised; scrollbars use inkFaint thumb on frost.

## Typography

| Face | Licence | Job |
|---|---|---|
| Livvic | SIL OFL 1.1, Google Fonts | Headings, at 400 to 500 |
| Figtree | SIL OFL 1.1, Google Fonts | All other text. 500 for emphasis and numbers |
| Geist Mono (Vercel) | SIL OFL 1.1 | Small labels and delivery codes |

Loaded with `next/font/google` (built into Next, no new package). Rules: IM Fell never below 40px except map labels in the SC cut; no italics; sentence case; no em dashes; at most four sizes per view; figures use `tabular-nums`. Inter and Space Grotesk from the scaffold are removed.

## Layout

- Mobile first at 390px, frame inset 16px (mobile), 32px (768px), 48px (1280px). 4/8 spacing only.
- Public map: the map plate fills the screen; a bottom sheet (peek 30%, open 85%) holds the nearest list and "most needed near you". Desktop: map left two thirds, sheet becomes a right column.
- Tap targets at least 48px; primary actions sit in the bottom third, thumb reach.

```text
┌─────────────────────────────┐
│ Blanket Run      Delhi ▾  ◎ │  corner chrome: wordmark | city | locate
│                             │
│   ·  SOUTH EAST DELHI  ·    │  atlas plate, IM Fell SC labels
│        ◆ 20 short           │  ember mark = shelter short
│   ▲ 25 waiting    ~ Yamuna  │  glacier mark = drop point stock
│                         [+] │  zoom in
│                         [−] │  zoom out
├─────────────────────────────┤
│ Most needed near you        │  sheet peek
│ 28 adult blankets · 2 places│
│ [ 2 km ][ 5 km ][ 10 ][ 25 ]│
└─────────────────────────────┘
```

## Elevation and depth

Paper on paper: sheets use a 1px line plus `0 1px 2px rgb(20 33 43 / .06), 0 8px 24px rgb(20 33 43 / .08)`. No glass, no glow, no blur. The map plate sits flat; depth on the map comes from ink hatching, not shadows.

## Shapes

- Map marks: shelter = a small lantern (ember fill when short, ink outline when met); drop point = a triangle (glacier); unverified = dashed outline, inkFaint.
- Routes: 2px ink dotted line (`stroke-dasharray: 1 6`, round caps).
- Radius: 12px controls, 20px sheet tops, 0 for the map plate. Pills only for the radius chip group.

## Motion

- **Signature: the ink route.** When a claim is made, a dotted route draws from the drop point to the shelter (stroke-dashoffset, 900ms, `cubic-bezier(0.22, 1, 0.36, 1)`). The same draw is used on the landing and on delivery. Nothing else on screen animates at the same time.
- Zoom between plates: 400ms scale and crossfade around the tapped marker.
- Snowfall: a light canvas layer on the landing hero only, paused off-screen.
- Feedback: 150ms press (`scale(0.98)` plus colour step). Buttons never fade on hover.
- Reduced motion: routes appear fully drawn, zoom is a 200ms crossfade, no snow.

## Components

- Primary button: ember fill, frostRaised label, 52px tall, press darkens to rust.
- Need card: count first (figure style, ember), item words, shelter, distance, deadline in plain words ("by 9 pm").
- Conflict state: rust rule above, "Just claimed by Arjun", then the next best match as one tap.
- Walk-in card (unverified place): address, "Open in maps", the line "Not verified on Blanket Run yet. Donate in person."
- Delivery code: Plex Mono, letter spaced, on frostRaised.

## Voice and content

Short, plain, warm. "Claim bundle", "Bring kids' jackets". Numbers are real or from seed data labelled as demo. No emoji in chrome. Errors say what happened and what to do next.

## Do's and don'ts

- Do keep ember for need and action only. Don't use it for decoration.
- Do letter place names on the map in the atlas face. Don't use the atlas face for buttons or body.
- Do show distance on every place. Don't show a place without its verification state.
- Don't add snowflake icons, frosted glass, glows, or gradients behind text.

## Open decisions

- Real district outlines (needs a licensed GeoJSON) vs marker-only districts (current spec).
- Whether run mode switches automatically after sunset or only during an active claim (current: active claim only).

## Decision log

- 2026-12-19: Moved from the Frost Atlas map-first look to a list-first catalogue: white ground, ice blue, Geist at light weights, illustrated cards. The map stays as an optional view. Reason: judges and first-time users read a clean list faster than a map.
- 2026-12-19: Ember moved from #B23E12 to honey amber #8F5A12 (5.8:1 on white). Reason: the red read as an error, not as warmth.
- 2026-12-19: Type moved to Figtree (text) and Funnel Display (headings), Geist Mono kept for codes. Login and register became a two-step split screen with a CC0 photo column. Reason: the owner wanted the cleaner pairing and auth layout from a previous project.
- 2026-12-20: Headings moved from Funnel Display to Livvic. No serif and no handwriting faces anywhere. Reason: the owner wants soft, round type with feeling.
- 2026-12-20: Places moved to the landing's night blue and lamp amber for shelters, a pale wool band for drop points, and photos instead of drawings. Reason: the owner wants real pictures, warmer colour and a clear break between who needs and who collects.
- 2026-12-20: The steel-blue accent `#1f5f8b` became night blue `#1d3a6e` across every app screen, and the drawn item and role art became photos (the place set plus two Pexels jacket photos). Reason: the owner saw two blues and two picture styles between Places and the role screens; one blue and one photo style read as one product.
- 2026-12-20: Places lists became open rows ruled by hairlines instead of cards, and the hero photo fades into the night header with no border. Reason: the owner found the page crowded with boxes and the header edge too sharp.
