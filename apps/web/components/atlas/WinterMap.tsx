"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { areaLabel, nearestArea, useWhere } from "@/lib/where";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { defaultView, distanceKm, nearest, screenClusters, type LatLon, type ZoomLevel } from "@repo/domain";
import BrandMark from "@/components/ui/BrandMark";
import { fetchAtlas, toDropPoints, toMapPlaces, toNeeds } from "@/lib/atlas";
import type { AtlasOrg } from "@/lib/atlas-data";
import AtlasSheet from "./AtlasSheet";
import MapKey, { AccountLink } from "./MapKey";
import IceMap, { levelForZoom, zoomForLevel, type Camera, type CameraCommand } from "./IceMap";
import type { IceMark } from "./marks";

const FALLBACK = { fallbackCity: "Delhi", maxKm: 60 };
const REGION_NAME = "Delhi NCR";
const PADDING = { top: 120, bottom: 48, left: 16, right: 80 };
/** Marks closer than this on screen are grouped, so none ever overlap. */
const MARK_GAP_PX = 88;

type Target = "region" | "city" | "district";
type CommandInput =
  | { kind: "fit"; points: LatLon[]; minZoom: number; maxZoom: number }
  | { kind: "fly"; to: LatLon; zoom: number }
  | { kind: "zoomBy"; delta: number };

function getPosition(): Promise<LatLon> {
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      reject,
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300_000 },
    ),
  );
}

/** For a shelter with an open need, the nearest verified drop point holding that item. */
function suggestedRoute(org: AtlasOrg, orgs: readonly AtlasOrg[]) {
  const first = org.needs.find((n) => n.open > 0);
  if (org.status !== "VERIFIED" || !first) return null;
  const sources = orgs.filter(
    (o) => o.id !== org.id && o.status === "VERIFIED" && o.stock.some((s) => s.kind === first.kind && s.size === first.size && s.qty > 0),
  );
  const from = nearest(org, sources, { limit: 1 })[0];
  return from ? { from, to: org } : null;
}

export default function WinterMap({ initialPlaceId = null }: { initialPlaceId?: string | null }) {
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ["atlas"], queryFn: fetchAtlas, refetchInterval: 15_000 });
  const [camera, setCamera] = useState<Camera>({ zoom: zoomForLevel.city, center: { lat: 28.6139, lon: 77.209 } });
  const [command, setCommand] = useState<CameraCommand | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(initialPlaceId);
  const saved = useWhere((st) => st.where);
  const setWhere = useWhere((st) => st.set);
  const router = useRouter();
  const [you, setYou] = useState<LatLon | null>(() => (saved?.source === "gps" ? { lat: saved.lat, lon: saved.lon } : null));
  const [locating, setLocating] = useState<"idle" | "busy" | "denied">("idle");
  const [mapFailed, setMapFailed] = useState(false);
  // Without the visitor's location we measure from the map centre, so start wide.
  const [radiusKm, setRadiusKm] = useState(10);
  const commandId = useRef(0);
  const framed = useRef(false);

  const send = useCallback((c: CommandInput) => setCommand({ ...c, id: ++commandId.current }), []);

  const cities = useMemo(() => data?.cities ?? [], [data]);
  const orgs = useMemo(() => data?.orgs ?? [], [data]);
  const places = useMemo(() => toMapPlaces(orgs), [orgs]);
  const level: ZoomLevel = levelForZoom(camera.zoom);

  const placesIn = useCallback(
    (city?: string, district?: string) => orgs.filter((o) => (!city || o.city === city) && (!district || o.district === district)),
    [orgs],
  );

  // Frame the visitor's city once data arrives: their location if already allowed, else Delhi.
  useEffect(() => {
    if (!cities.length || framed.current) return;
    framed.current = true;
    const opened = orgs.find((o) => o.id === initialPlaceId);
    if (opened) return send({ kind: "fly", to: opened, zoom: 14 });
    const frameCity = (from?: LatLon) => {
      const city = defaultView(cities, from, FALLBACK).city ?? FALLBACK.fallbackCity;
      send({ kind: "fit", points: placesIn(city), minZoom: zoomForLevel.city, maxZoom: 12 });
    };
    if (!("permissions" in navigator)) return frameCity();
    navigator.permissions
      .query({ name: "geolocation" })
      .then(async (status) => {
        if (status.state !== "granted") return frameCity();
        const pos = await getPosition();
        setYou(pos);
        frameCity(pos);
      })
      .catch(() => frameCity());
  }, [cities, placesIn, send, orgs, initialPlaceId]);

  const locate = useCallback(async () => {
    setLocating("busy");
    try {
      const pos = await getPosition();
      setYou(pos);
      setWhere({ ...pos, label: `near ${areaLabel(nearestArea(pos))}`, source: "gps" });
      setSelectedId(null);
      send({ kind: "fly", to: pos, zoom: 12.6 });
      setLocating("idle");
    } catch {
      setLocating("denied");
    }
  }, [send, setWhere]);

  /** The map's centre becomes "my location", and the list opens sorted nearest first. */
  const listNearHere = () => {
    const c = camera.center;
    setWhere({ lat: c.lat, lon: c.lon, label: `near ${areaLabel(nearestArea(c))}`, source: "map" });
    router.push("/places#places");
  };

  // Rounded so small pans don't regroup; marks only regroup when the zoom really changes.
  const zoomStep = Math.round(camera.zoom * 4) / 4;
  const marks: IceMark[] = useMemo(() => {
    const statusOf = new Map(orgs.map((o) => [o.id, o.status]));
    const kindOf = new Map(places.map((p) => [p.id, p.kind]));
    return screenClusters(places, zoomStep, MARK_GAP_PX).map((c) => {
      const id = c.placeIds.length === 1 ? c.placeIds[0]! : null;
      return id ? { ...c, place: { kind: kindOf.get(id)!, status: statusOf.get(id)! } } : c;
    });
  }, [places, orgs, zoomStep]);

  const warmth = useMemo(() => places.filter((p) => p.kind === "shelter" && p.short > 0), [places]);

  // Where the visitor is looking: nearest city to the centre, and at street level the nearest place's district.
  const here = useMemo(() => {
    const c = camera.center;
    const city = cities.map((x) => ({ name: x.name, km: distanceKm(c, x) })).sort((a, b) => a.km - b.km)[0];
    const near = nearest(c, orgs, { limit: 1 })[0];
    return {
      city: level !== "region" && city && city.km < 40 ? city.name : undefined,
      district: level === "district" && near && near.distanceKm < 4 ? near.district : undefined,
    };
  }, [camera.center, cities, orgs, level]);

  const origin: LatLon = you ?? camera.center;
  const originLabel = you ? "you" : (here.district ?? here.city ?? REGION_NAME);

  const selected = orgs.find((o) => o.id === selectedId) ?? null;
  const route = selected ? suggestedRoute(selected, orgs) : null;

  const activate = (mark: IceMark) => {
    if (mark.place) {
      setSelectedId(mark.placeIds[0] ?? null);
      send({ kind: "fly", to: mark, zoom: Math.max(camera.zoom, 14) });
      return;
    }
    // Open the group: frame its places, zooming in at least far enough for them to separate.
    const pts = orgs.filter((o) => mark.placeIds.includes(o.id));
    send({ kind: "fit", points: pts, minZoom: Math.min(16, camera.zoom + 1.5), maxZoom: 16 });
  };
  const focusOrg = (id: string) => {
    const org = orgs.find((o) => o.id === id);
    if (!org) return;
    setSelectedId(id);
    send({ kind: "fly", to: org, zoom: Math.max(camera.zoom, 14) });
  };
  const goTo = (target: Target) => {
    setSelectedId(null);
    if (target === "region") send({ kind: "fit", points: orgs, minZoom: 8, maxZoom: zoomForLevel.region });
    else if (target === "city") send({ kind: "fit", points: placesIn(here.city), minZoom: zoomForLevel.city, maxZoom: 12.2 });
    else send({ kind: "fit", points: placesIn(here.city, here.district), minZoom: zoomForLevel.district, maxZoom: 15 });
  };

  const crumbs: { label: string; target: Target }[] = [{ label: REGION_NAME, target: "region" }];
  if (here.city) crumbs.push({ label: here.city, target: "city" });
  if (here.district) crumbs.push({ label: here.district, target: "district" });

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-frost lg:grid lg:grid-cols-[minmax(0,1fr)_448px]">
      <section aria-label="Map" className="relative min-h-0 flex-[1_1_58%] lg:h-dvh">
        {!isError && !mapFailed && (
          <IceMap
            marks={marks}
            warmth={warmth}
            selectedPlaceId={selectedId}
            route={route}
            you={you}
            command={command}
            padding={PADDING}
            onCamera={setCamera}
            onActivate={activate}
            onError={() => setMapFailed(true)}
          />
        )}
        <div aria-hidden="true" className="ice-frost-edge pointer-events-none absolute inset-0 z-[1]" />

        <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-4 p-4 md:p-8">
          <div className="pointer-events-auto rounded-2xl border border-line bg-frost-raised px-4 pt-3 pb-1 shadow-sheet">
            <Link href="/" className="flex items-center gap-2 text-xl font-medium leading-none tracking-tight text-ink">
              <BrandMark size={28} />
              Blanket Run
            </Link>
            <nav aria-label="Map level">
              <ol className="flex flex-wrap items-center gap-x-2 text-sm text-ink-muted">
                {crumbs.map((c, i) => (
                  <li key={c.label} className="flex items-center gap-2">
                    {i > 0 && <span aria-hidden="true">/</span>}
                    {i === crumbs.length - 1 ? (
                      <span aria-current="location" className="inline-flex min-h-11 items-center font-medium text-ink">{c.label}</span>
                    ) : (
                      <button type="button" onClick={() => goTo(c.target)} className="min-h-11 underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink">
                        {c.label}
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            </nav>
          </div>
          <div className="pointer-events-auto flex gap-2">
            <button type="button" onClick={listNearHere} className="hidden min-h-11 items-center gap-2 rounded-xl bg-ice px-4 text-sm font-medium text-white shadow-sheet transition-colors duration-150 hover:bg-ice-press active:scale-[0.98] sm:inline-flex">
              <svg viewBox="0 0 20 20" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" aria-hidden="true"><path d="M10 18s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" /><circle cx={10} cy={8} r={2.2} /></svg>
              Places near here
            </button>
            <Link href="/places" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-frost-raised px-4 text-sm font-medium text-ink shadow-sheet transition-colors duration-150 hover:border-ice hover:bg-ice-tint hover:text-ice active:scale-[0.98]">
              <svg viewBox="0 0 20 20" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" aria-hidden="true"><path d="M4 5h12M4 10h12M4 15h12" /></svg>
              List view
            </Link>
            <AccountLink />
          </div>
        </header>

        {(isPending || isError || mapFailed) && (
          <div className="absolute inset-0 z-[2] grid place-items-center p-8 text-center" role={isPending ? "status" : "alert"}>
            {isPending ? (
              <p className="text-ink-muted">Laying down the ice…</p>
            ) : (
              <div>
                <p className="font-medium text-ink">{mapFailed ? "The map tiles didn't load." : "The map didn't load."}</p>
                <p className="mt-1 text-ink-muted">{mapFailed ? "The list beside it still works. Try again in a moment." : "Check your connection, then try again."}</p>
                <button type="button" onClick={() => { setMapFailed(false); refetch(); }} className="mt-4 min-h-11 rounded-xl bg-ice px-5 font-medium text-white hover:bg-ice-press active:scale-[0.98]">Try again</button>
              </div>
            )}
          </div>
        )}

        <div className="absolute right-4 bottom-12 z-10 flex flex-col overflow-hidden rounded-xl border border-line bg-frost-raised shadow-sheet md:right-8">
          <button type="button" onClick={locate} aria-label="Use my location" title="Use my location" disabled={locating === "busy"}
            className="grid size-12 place-items-center border-b border-line text-ink hover:bg-mist active:scale-[0.98] disabled:text-ink-faint">
            <svg viewBox="0 0 24 24" width={20} height={20} fill="none" aria-hidden="true"><circle cx={12} cy={12} r={4} stroke="currentColor" strokeWidth={1.75} /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" /></svg>
          </button>
          <button type="button" onClick={() => send({ kind: "zoomBy", delta: 1.4 })} aria-label="Zoom in"
            className="grid size-12 place-items-center border-b border-line text-2xl leading-none text-ink hover:bg-mist active:scale-[0.98]">+</button>
          <button type="button" onClick={() => send({ kind: "zoomBy", delta: -1.4 })} aria-label="Zoom out"
            className="grid size-12 place-items-center text-2xl leading-none text-ink hover:bg-mist active:scale-[0.98]">−</button>
        </div>
        <MapKey />
        {locating === "denied" && (
          <p role="status" className="absolute top-36 left-4 z-10 max-w-[60%] rounded-xl border border-line bg-frost-raised px-3 py-2 text-sm text-ink shadow-sheet md:left-8">
            Location is off. You can still move the map and tap places.
          </p>
        )}
      </section>

      <AtlasSheet
        orgs={orgs}
        dropPoints={toDropPoints(orgs)}
        needs={toNeeds(orgs)}
        origin={origin}
        originLabel={originLabel}
        radiusKm={radiusKm}
        onRadius={setRadiusKm}
        selected={selected}
        route={route}
        onFocus={focusOrg}
        onClear={() => setSelectedId(null)}
      />
    </div>
  );
}
