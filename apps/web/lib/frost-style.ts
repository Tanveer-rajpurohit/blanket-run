import type { Map as MapLibreMap, StyleSpecification } from "maplibre-gl";

/**
 * Base map. OpenFreeMap needs no key, for local and Docker runs. On AWS set
 * NEXT_PUBLIC_MAP_STYLE_URL to an Amazon Location style, e.g.
 * https://maps.geo.ap-south-1.amazonaws.com/v2/styles/Monochrome/descriptor?key=KEY&color-scheme=Light
 * Either way frostify() repaints it into the winter palette.
 */
export const mapStyleUrl = () => process.env.NEXT_PUBLIC_MAP_STYLE_URL || "https://tiles.openfreemap.org/styles/positron";
/** The map server, so pages can open the connection before the map code asks for anything. */
export const mapOrigin = () => new URL(mapStyleUrl()).origin;

/** Map paint cannot read CSS variables, so these mirror DESIGN.md tokens. */
export const ice = {
  land: "#e6eef3",
  landRaised: "#f8fafb",
  residential: "#dfe8ee",
  park: "#d3e6df",
  wood: "#c9e0d6",
  water: "#9fc6dc",
  waterLine: "#5f97b5",
  building: "#d6e1e8",
  buildingEdge: "#c3d1da",
  roadMajor: "#ffffff",
  roadCasing: "#b4c5d0",
  roadMinor: "#f4f8fa",
  motorway: "#ffffff",
  motorwayCasing: "#8fb2c6",
  rail: "#a9bac5",
  boundary: "#b4c5d0",
  ink: "#14212b",
  inkMuted: "#4a5a66",
  inkFaint: "#7d8e99",
  glacier: "#2b6584",
  ember: "#b23e12",
  emberSoft: "#f0b37e",
} as const;

/** A small tile of frozen water: pale ice with hairline cracks. Seeded so it never shimmers. */
function iceTile(size = 96): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d")!;
  g.fillStyle = ice.water;
  g.fillRect(0, 0, size, size);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.lineCap = "round";
  for (let i = 0; i < 9; i++) {
    let x = rand() * size;
    let y = rand() * size;
    g.beginPath();
    g.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      x += (rand() - 0.5) * 34;
      y += (rand() - 0.5) * 34;
      g.lineTo(x, y);
    }
    g.strokeStyle = i % 3 ? "rgba(255,255,255,0.85)" : "rgba(43,101,132,0.3)";
    g.lineWidth = i % 3 ? 1.2 : 0.8;
    g.stroke();
  }
  return g.getImageData(0, 0, size, size);
}

/** Bare ground, so pins can show before the streets arrive. */
export const groundStyle = (): StyleSpecification => ({
  version: 8,
  sources: {},
  layers: [{ id: "background", type: "background", paint: { "background-color": ice.land } }],
});

/** The street style. The map server sometimes leaves a request hanging, so each try is cut short and repeated. */
async function downloadStreets(tries = 3): Promise<StyleSpecification> {
  try {
    const res = await fetch(mapStyleUrl(), { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`Map style: ${res.status}`);
    return (await res.json()) as StyleSpecification;
  } catch (e) {
    if (tries <= 1) throw e;
    return downloadStreets(tries - 1);
  }
}

let streets: Promise<StyleSpecification> | null = null;

/**
 * Starts the street style download once per visit and shares it, so it runs alongside the map code
 * instead of after it. A failure is forgotten, so the next call tries again.
 * Each caller gets its own copy: MapLibre keeps the object it is given.
 */
export function fetchStreets(): Promise<StyleSpecification> {
  streets ??= downloadStreets().catch((e: unknown) => {
    streets = null;
    throw e;
  });
  return streets.then((style) => structuredClone(style));
}

type Paint = Record<string, unknown>;

/** Picks the winter paint for a layer from its type and id. Works on OpenMapTiles and Amazon Location styles. */
function paintFor(type: string, id: string): Paint | null {
  const has = (...words: string[]) => words.some((w) => id.includes(w));
  if (type === "background") return { "background-color": ice.land };
  if (type === "fill") {
    if (has("water", "ocean", "sea", "lake", "river")) return { "fill-pattern": "frost-ice" };
    if (has("glacier", "ice")) return { "fill-color": ice.landRaised };
    if (has("wood", "forest")) return { "fill-color": ice.wood };
    if (has("park", "grass", "green", "landcover")) return { "fill-color": ice.park };
    if (has("building")) return { "fill-color": ice.building, "fill-outline-color": ice.buildingEdge };
    if (has("residential", "landuse")) return { "fill-color": ice.residential };
    if (has("aeroway", "airport")) return { "fill-color": ice.residential };
    return null;
  }
  if (type === "line") {
    if (has("water", "river", "stream", "canal")) return { "line-color": ice.waterLine };
    if (has("rail")) return { "line-color": ice.rail };
    if (has("boundary", "border", "admin")) return { "line-color": ice.boundary };
    if (has("motorway", "trunk") && has("casing")) return { "line-color": ice.motorwayCasing };
    if (has("casing")) return { "line-color": ice.roadCasing };
    if (has("motorway", "trunk")) return { "line-color": ice.motorway };
    if (has("motorway", "major", "trunk", "primary", "highway", "road", "street", "path", "minor", "aeroway"))
      return { "line-color": has("minor", "path", "service") ? ice.roadMinor : ice.roadMajor };
    return null;
  }
  if (type === "symbol") {
    const isPlace = has("city", "town", "country", "state", "capital");
    if (has("other", "village", "suburb", "neighbourhood"))
      return { "text-color": ice.inkFaint, "text-halo-color": ice.land, "text-halo-width": 1.4 };
    const isWater = has("water", "waterway");
    return {
      "text-color": isWater ? ice.glacier : isPlace ? ice.ink : ice.inkMuted,
      "text-halo-color": ice.land,
      "text-halo-width": 1.6,
    };
  }
  return null;
}

/** Zoom where small area names (suburbs, villages) start to show. */
const MINOR_LABEL_ZOOM = 12.5;

/** Repaints whatever base style loaded into the frozen-city palette. */
export function frostify(map: MapLibreMap) {
  if (!map.hasImage("frost-ice")) map.addImage("frost-ice", iceTile(), { pixelRatio: 2 });
  for (const layer of map.getStyle().layers ?? []) {
    // Shaded relief and road shields fight the marks; the ice reads cleaner without them.
    if (layer.type === "raster" || layer.type === "hillshade" || /shield|poi/.test(layer.id)) {
      map.setLayoutProperty(layer.id, "visibility", "none");
      continue;
    }
    // Small area names crowd the city view; they appear once someone zooms into a district.
    if (layer.type === "symbol" && /other|village|suburb|neighbourhood|hamlet|quarter/.test(layer.id.toLowerCase()))
      map.setLayerZoomRange(layer.id, Math.max(layer.minzoom ?? 0, MINOR_LABEL_ZOOM), layer.maxzoom ?? 24);
    const paint = paintFor(layer.type, layer.id.toLowerCase());
    if (!paint) continue;
    // paintFor only returns properties valid for the layer's type, so these always apply.
    for (const [prop, value] of Object.entries(paint)) map.setPaintProperty(layer.id, prop, value);
  }
}
