# Spec: Winter Map (find, give, deliver by distance)

## Overview

Every team gets the same brief, so the board alone will not stand out. Blanket Run adds the step other teams skip: **the donor**. A public Winter Map opens on the visitor's own city, shows where to drop blankets and jackets, and what shelters nearby are short of. The same map, zoomed from region to city to district, is how volunteers see stock and needs by distance. This also answers last round's judge feedback: "add basic distance or neighbourhood filters".

### Who gives to whom (decided)

```text
Donor (public, no login)
   │  drops blankets / jackets
   ▼
Collection point (NGO office, gurudwara, RWA hall, college drop box)
   │  logs stock (photo + Bedrock, or manual)
   ▼
Volunteer run (claims a bundle, carries it)
   │
   ▼
Night shelter (rain basera, NGO shelter) ──> people sleeping out in the cold
```

- Donors never hand items to shelters or people directly. They give to a collection point, which keeps stock counts honest.
- A shelter is the end of the chain in the app. What happens inside the shelter is out of scope.
- The donor needs no account. The map, the nearest drop points and "most needed near you" are public.

### Map zoom model

| Level | What one marker is | Default when |
|---|---|---|
| `region` | a city (Delhi, Noida, Gurugram, ...) | zooming out from a city |
| `city` | a district inside the focused city | **first load** (the visitor's city) |
| `district` | one collection point or shelter | zooming into a district |

Every marker shows the same four numbers: drop points, shelters, items waiting (stock at points), items short (open need at shelters).

## Slice 1: Distance core (shared, `packages/domain`)

- [ ] Distance between two coordinates is returned in kilometres, rounded to 0.1 km
- [ ] Distance from a place to itself is 0
- [ ] Distance is the same in both directions
- [ ] Nearest places are listed closest first, each with its distance
- [ ] A radius filter drops places farther than the radius
- [ ] A place exactly on the radius is kept
- [ ] A result limit returns only the N closest
- [ ] An empty place list returns an empty result

## Slice 2: Zoom model and clusters (shared, `packages/domain`)

- [ ] Zooming in goes region → city → district and stops at district
- [ ] Zooming out goes district → city → region and stops at region
- [ ] The first view is the city nearest the visitor's location
- [ ] The first view falls back to the default city when location is unknown
- [ ] The first view falls back to the default city when the visitor is far from every known city
- [ ] At region level there is one marker per city
- [ ] At city level there is one marker per district of the focused city only
- [ ] At district level there is one marker per place in the focused district only
- [ ] A marker counts its drop points and shelters
- [ ] A marker sums items waiting and items short of the places inside it
- [ ] A marker sits at the average position of the places inside it
- [ ] Markers are ordered by items short, most short first

## Slice 3: Donor guidance (shared, `packages/domain`)

- [ ] "Most needed near you" lists item types short at shelters within the radius, most short first
- [ ] "Most needed near you" ignores cancelled needs and needs with nothing open
- [ ] "Most needed near you" ignores shelters outside the radius
- [ ] "Most needed near you" counts how many shelters are short of each item type
- [ ] Drop points near the donor are listed closest first within the radius

## Slice 4: Places carry city and district (backend, later)

- [ ] A collection point or shelter is saved with its city and district
- [ ] Adding a place without a city or district is rejected with a clear message
- [ ] The public board returns city and district for every place
- [ ] Seed data covers at least 2 cities and 3 districts in Delhi

## Slice 5: Winter Map screen (frontend, later)

- [ ] The map opens on the visitor's city at city level
- [ ] Zoom in and zoom out buttons change the level and are at least 44 px
- [ ] Tapping a marker zooms into it
- [ ] A radius chip row (2, 5, 10, 25 km) filters the nearest list
- [ ] The nearest list shows drop points with distance and what is most needed nearby
- [ ] The map works with location denied, starting at the default city
- [ ] With reduced motion, zoom changes have no animation

## Data shapes

```ts
type ZoomLevel = "region" | "city" | "district";

interface MapPlace {
  id: string; name: string; kind: "point" | "shelter";
  city: string; district: string; lat: number; lon: number;
  waiting: number; // items available at a point (0 for shelters)
  short: number;   // open need at a shelter (0 for points)
}

interface MapCluster {
  id: string; label: string; level: ZoomLevel; lat: number; lon: number;
  points: number; shelters: number; waiting: number; short: number;
  placeIds: string[];
}
```

## Out of scope

- Turn-by-turn routes (Amazon Location route distance can replace straight-line distance later)
- Street outreach spots (people sleeping outside shelters); a strong later idea, not this slice
- Donor accounts, donation receipts, pledges
- Drawing real district boundaries; districts are markers, not outlines
- Money donations, food, medicine

## Technical context

- Patterns: shared pure functions in `packages/domain`, tested with `node --test` like `apps/backend/tests`
- The backend already has a straight-line `km()` helper in `apps/backend/src/board/service.ts`; it moves to the shared module in Slice 4
- Map art is our own illustrated winter style (SVG); Amazon Location for geocoding addresses into lat/lon
- Risk: MODERATE (user-facing, no money, no concurrency)
