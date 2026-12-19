"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { RADII, currentPosition, useWhere } from "@/lib/where";
import { useHydrated } from "@/components/app/DemoProvider";
import { useLocate } from "@/components/places/NearYou";
import { useQuery } from "@tanstack/react-query";
import { distanceKm, nearest, screenClusters, type LatLon, type ZoomLevel } from "@repo/domain";
import BrandMark from "@/components/ui/BrandMark";
import { fetchAtlas, toDropPoints, toMapPlaces, toNeeds } from "@/lib/atlas";
import type { AtlasOrg } from "@/lib/atlas-data";
import AtlasSheet from "./AtlasSheet";
import MapKey, { AccountLink } from "./MapKey";
import IceMap, { levelForZoom, zoomForLevel, type Camera, type CameraCommand } from "./IceMap";
import type { IceMark } from "./marks";

const HOME_CITY = "Delhi";
/** Further than this from every city we cover, the map is looking at somewhere else. */
const REGION_KM = 60;
const REGION_NAME = "Delhi NCR";
const PADDING = { top: 120, bottom: 48, left: 16, right: 80 };
/** The corners of a circle, for framing it. */
const around = (p: LatLon, km: number): LatLon[] => {
  const dLat = km / 111.2;
  const dLon = dLat / Math.cos((p.lat * Math.PI) / 180);
  return [{ lat: p.lat - dLat, lon: p.lon - dLon }, { lat: p.lat + dLat, lon: p.lon + dLon }];
};
/** Marks closer than this on screen are grouped, so none ever overlap. */
const MARK_GAP_PX = 88;

type Target = "region" | "city" | "district";
type CommandInput =
  | { kind: "fit"; points: LatLon[]; minZoom: number; maxZoom: number }
  | { kind: "fly"; to: LatLon; zoom: number }
  | { kind: "zoomBy"; delta: number };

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
  const where = useWhere((st) => st.where);
  const setWhere = useWhere((st) => st.set);
  const hydrated = useHydrated();
  // Every distance starts here. It only changes when the visitor says where they are, never when the map moves.
  const you = useMemo<LatLon | null>(() => (where ? { lat: where.lat, lon: where.lon } : null), [where]);
  const framedFor = useRef<string | null>(null);
  const { busy: isLocating, isDenied, locate } = useLocate(() => {
    setSelectedId(null);
    framedFor.current = ""; // the same spot again still brings the map back to it
  });
  const [mapFailed, setMapFailed] = useState(false);
  const [pickedKm, setPickedKm] = useState<number | null>(null);
  const commandId = useRef(0);

  const send = useCallback((c: CommandInput) => setCommand({ ...c, id: ++commandId.current }), []);

  const cities = useMemo(() => data?.cities ?? [], [data]);
  const orgs = useMemo(() => data?.orgs ?? [], [data]);
  const places = useMemo(() => toMapPlaces(orgs), [orgs]);
  const level: ZoomLevel = levelForZoom(camera.zoom);

  const placesIn = useCallback(
    (city?: string, district?: string) => orgs.filter((o) => (!city || o.city === city) && (!district || o.district === district)),
    [orgs],
  );

  // Until a distance is picked: the shortest one that reaches both a shelter and somewhere to give.
  const radiusKm = useMemo(() => {
    if (pickedKm || !you) return pickedKm ?? RADII.at(-1)!;
    const reaches = (km: number, test: (o: AtlasOrg) => boolean) => orgs.some((o) => test(o) && distanceKm(you, o) <= km);
    return RADII.find((km) => reaches(km, (o) => o.housesPeople) && reaches(km, (o) => o.takesDonations)) ?? RADII.at(-1)!;
  }, [pickedKm, you, orgs]);

  // Someone who already shared their location isn't asked for it again.
  const asked = useRef(false);
  useEffect(() => {
    if (!hydrated || asked.current || !("permissions" in navigator)) return;
    asked.current = true;
    if (useWhere.getState().where) return;
    navigator.permissions
      .query({ name: "geolocation" })
      .then(async (status) => { if (status.state === "granted") setWhere(await currentPosition()); })
      .catch(() => undefined);
  }, [hydrated, setWhere]);

  // Frame the circle around the visitor, or Delhi while we don't know where they are.
  useEffect(() => {
    if (!hydrated || !orgs.length) return;
    const key = you ? `${you.lat},${you.lon},${radiusKm}` : "delhi";
    if (framedFor.current === key) return;
    const isFirst = framedFor.current === null;
    framedFor.current = key;
    const opened = isFirst && orgs.find((o) => o.id === initialPlaceId);
    if (opened) return send({ kind: "fly", to: opened, zoom: 14 });
    if (!you) return send({ kind: "fit", points: placesIn(HOME_CITY), minZoom: 10, maxZoom: 12 });
    send({ kind: "fit", points: around(you, radiusKm), minZoom: 8, maxZoom: 15 });
  }, [hydrated, orgs, you, radiusKm, placesIn, send, initialPlaceId]);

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

  const isAway = cities.length > 0 && cities.every((c) => distanceKm(camera.center, c) > REGION_KM);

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
            reachKm={you ? radiusKm : null}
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
            <Link href="/" className="flex items-center gap-2 text-xl font-medium leading-none tracking-tight whitespace-nowrap text-ink">
              <BrandMark size={28} className="max-sm:hidden" />
              Blanket Run
            </Link>
            <nav aria-label="Map level">
              <ol className="flex flex-wrap items-center gap-x-2 text-sm text-ink-muted">
                {crumbs.map((c, i) => (
                  <li key={c.label} className="flex items-center gap-2">
                    {i > 0 && <span aria-hidden="true">/</span>}
                    {i === crumbs.length - 1 && !isAway ? (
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
            <Link href="/places" className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl border border-line bg-frost-raised px-4 text-sm font-medium text-ink shadow-sheet transition-colors duration-150 hover:border-ice hover:bg-ice-tint hover:text-ice active:scale-[0.98]">
              <svg viewBox="0 0 20 20" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" aria-hidden="true" className="max-sm:hidden"><path d="M4 5h12M4 10h12M4 15h12" /></svg>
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
          <button type="button" onClick={locate} aria-label="Use my location" title="Use my location" disabled={isLocating}
            className="grid size-12 place-items-center border-b border-line text-ink hover:bg-mist active:scale-[0.98] disabled:text-ink-faint">
            <svg viewBox="0 0 24 24" width={20} height={20} fill="none" aria-hidden="true"><circle cx={12} cy={12} r={4} stroke="currentColor" strokeWidth={1.75} /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" /></svg>
          </button>
          <button type="button" onClick={() => send({ kind: "zoomBy", delta: 1.4 })} aria-label="Zoom in"
            className="grid size-12 place-items-center border-b border-line text-2xl leading-none text-ink hover:bg-mist active:scale-[0.98]">+</button>
          <button type="button" onClick={() => send({ kind: "zoomBy", delta: -1.4 })} aria-label="Zoom out"
            className="grid size-12 place-items-center text-2xl leading-none text-ink hover:bg-mist active:scale-[0.98]">−</button>
        </div>
        <MapKey />
        {isDenied && (
          <p role="status" className="absolute top-36 left-4 z-10 max-w-[60%] rounded-xl border border-line bg-frost-raised px-3 py-2 text-sm text-ink shadow-sheet md:left-8">
            Your browser didn&apos;t share a location. Type your area in the list instead.
          </p>
        )}
      </section>

      <AtlasSheet
        orgs={orgs}
        dropPoints={toDropPoints(orgs)}
        needs={toNeeds(orgs)}
        you={you}
        radiusKm={radiusKm}
        onRadius={setPickedKm}
        selected={selected}
        route={route}
        onFocus={focusOrg}
        onClear={() => setSelectedId(null)}
      />
    </div>
  );
}
