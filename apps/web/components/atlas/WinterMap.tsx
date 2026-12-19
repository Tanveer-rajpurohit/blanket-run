"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  clusters,
  defaultView,
  nearest,
  type LatLon,
  type MapView,
  zoomOut,
} from "@repo/domain";
import { centreOf, fetchAtlas, toDropPoints, toMapPlaces, toNeeds } from "@/lib/atlas";
import type { AtlasOrg } from "@/lib/atlas-data";
import AtlasPlate, { type PlateMark } from "./AtlasPlate";
import AtlasSheet from "./AtlasSheet";

const FALLBACK = { fallbackCity: "Delhi", maxKm: 60 };
const REGION_NAME = "Delhi NCR";

function usePlateSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 400, height: 520 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setSize({ width: Math.round(width), height: Math.round(height) });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

function getPosition(): Promise<LatLon> {
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      reject,
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300_000 },
    ),
  );
}

/** For a shelter with a need, the nearest verified drop point holding that item. */
function suggestedRoute(org: AtlasOrg, orgs: readonly AtlasOrg[]) {
  const first = org.needs.find((n) => n.open > 0);
  if (org.status !== "VERIFIED" || !first) return null;
  const sources = orgs.filter(
    (o) => o.id !== org.id && o.status === "VERIFIED" && o.stock.some((s) => s.kind === first.kind && s.size === first.size && s.qty > 0),
  );
  const from = nearest(org, sources, { limit: 1 })[0];
  return from ? { from, to: org } : null;
}

export default function WinterMap() {
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ["atlas"], queryFn: fetchAtlas, refetchInterval: 15_000 });
  const [plateRef, plateSize] = usePlateSize();
  const [view, setView] = useState<MapView | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [you, setYou] = useState<LatLon | null>(null);
  const [locating, setLocating] = useState<"idle" | "busy" | "denied">("idle");
  // Without the visitor's location we measure from the city centre, so start wider.
  const [radiusKm, setRadiusKm] = useState(10);

  const cities = useMemo(() => data?.cities ?? [], [data]);
  const orgs = useMemo(() => data?.orgs ?? [], [data]);
  const places = useMemo(() => toMapPlaces(orgs), [orgs]);
  const current: MapView = view ?? defaultView(cities, undefined, FALLBACK);

  // Use location only when the visitor already allowed it; never prompt on load.
  useEffect(() => {
    if (!cities.length || !("permissions" in navigator)) return;
    let cancelled = false;
    navigator.permissions
      .query({ name: "geolocation" })
      .then(async (status) => {
        if (status.state !== "granted" || cancelled) return;
        const pos = await getPosition();
        if (cancelled) return;
        setYou(pos);
        setView((v) => v ?? defaultView(cities, pos, FALLBACK));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [cities]);

  const locate = useCallback(async () => {
    setLocating("busy");
    try {
      const pos = await getPosition();
      setYou(pos);
      setSelectedId(null);
      setView(defaultView(cities, pos, FALLBACK));
      setLocating("idle");
    } catch {
      setLocating("denied");
    }
  }, [cities]);

  const marks: PlateMark[] = useMemo(() => {
    const byId = new Map(orgs.map((o) => [o.id, o]));
    return clusters(places, current.level, current).map((m) => {
      const org = current.level === "district" ? byId.get(m.placeIds[0] ?? "") : undefined;
      return org ? { ...m, place: { kind: org.housesPeople ? "shelter" : "point", status: org.status } } : m;
    });
  }, [places, orgs, current]);

  const focusPlaces = useMemo(
    () =>
      places.filter(
        (p) =>
          (current.level === "region" || p.city === current.city) &&
          (current.level !== "district" || p.district === current.district),
      ),
    [places, current],
  );
  const origin: LatLon = you ?? (focusPlaces.length ? centreOf(focusPlaces) : (cities[0] ?? { lat: 28.6139, lon: 77.209 }));
  const originLabel = you ? "you" : current.level === "district" ? current.district! : current.level === "city" ? `${current.city} centre` : REGION_NAME;

  const selected = orgs.find((o) => o.id === selectedId) ?? null;
  const route = selected ? suggestedRoute(selected, orgs) : null;

  const activate = (mark: PlateMark) => {
    if (current.level === "region") setView({ level: "city", city: mark.label });
    else if (current.level === "city") setView({ level: "district", city: current.city, district: mark.label });
    else setSelectedId(mark.placeIds[0] ?? null);
  };
  const goIn = () => {
    const target = marks.find((m) => !selectedId || m.placeIds.includes(selectedId)) ?? marks[0];
    if (target && current.level !== "district") activate(target);
  };
  const goOut = () => {
    setSelectedId(null);
    const level = zoomOut(current.level);
    setView(level === "region" ? { level } : { level, city: current.city });
  };
  const goTo = (next: MapView) => {
    setSelectedId(null);
    setView(next);
  };
  const focusOrg = (id: string) => {
    const org = orgs.find((o) => o.id === id);
    if (!org) return;
    setView({ level: "district", city: org.city, district: org.district });
    setSelectedId(id);
  };

  const plateKey = `${current.level}|${current.city ?? ""}|${current.district ?? ""}`;
  const crumbs: { label: string; view: MapView }[] = [{ label: REGION_NAME, view: { level: "region" } }];
  if (current.level !== "region") crumbs.push({ label: current.city!, view: { level: "city", city: current.city } });
  if (current.level === "district") crumbs.push({ label: current.district!, view: current });

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-frost lg:grid lg:grid-cols-[minmax(0,1fr)_440px]">
      <section aria-label="Map" className="relative min-h-0 flex-[1_1_56%] lg:h-dvh">
        <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-4 p-4 md:p-8">
          <div className="pointer-events-auto">
            <Link href="/" className="font-display text-2xl leading-none text-ink">Blanket Run</Link>
            <nav aria-label="Map level" className="mt-2">
              <ol className="flex flex-wrap items-center gap-x-2 text-sm text-ink-muted">
                {crumbs.map((c, i) => (
                  <li key={c.label} className="flex items-center gap-2">
                    {i > 0 && <span aria-hidden="true">/</span>}
                    {i === crumbs.length - 1 ? (
                      <span aria-current="page" className="font-semibold text-ink">{c.label}</span>
                    ) : (
                      <button type="button" onClick={() => goTo(c.view)} className="min-h-11 underline decoration-line underline-offset-4 hover:text-ink hover:decoration-ink">
                        {c.label}
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            </nav>
          </div>
          <Link href="/login" className="pointer-events-auto inline-flex min-h-11 items-center rounded-xl border border-ink bg-frost-raised px-4 text-sm font-semibold text-ink transition-colors duration-150 hover:bg-ink hover:text-frost-raised active:scale-[0.98]">
            Sign in
          </Link>
        </header>

        <div ref={plateRef} className="absolute inset-0">
          {isPending ? (
            <div className="grid h-full place-items-center text-ink-muted" role="status">Drawing the map…</div>
          ) : isError ? (
            <div className="grid h-full place-items-center p-8 text-center" role="alert">
              <div>
                <p className="font-semibold text-ink">The map didn&apos;t load.</p>
                <p className="mt-1 text-ink-muted">Check your connection, then try again.</p>
                <button type="button" onClick={() => refetch()} className="mt-4 min-h-11 rounded-xl bg-ember px-5 font-semibold text-frost-raised hover:bg-ember-press active:scale-[0.98]">Try again</button>
              </div>
            </div>
          ) : (
            <div key={plateKey} className="plate-enter h-full">
              <AtlasPlate width={plateSize.width} height={plateSize.height} level={current.level} marks={marks}
                selectedId={selectedId ? marks.find((m) => m.placeIds.includes(selectedId))?.id ?? null : null}
                onActivate={activate} route={route} you={you} />
            </div>
          )}
        </div>

        <div className="absolute right-4 bottom-12 z-10 flex flex-col overflow-hidden rounded-xl border border-ink bg-frost-raised shadow-sheet md:right-8">
          <button type="button" onClick={locate} aria-label="Use my location" title="Use my location"
            className="grid size-12 place-items-center border-b border-line text-ink hover:bg-frost active:scale-[0.98] disabled:text-ink-faint" disabled={locating === "busy"}>
            <svg viewBox="0 0 24 24" width={20} height={20} fill="none" aria-hidden="true"><circle cx={12} cy={12} r={4} stroke="currentColor" strokeWidth={1.75} /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" /></svg>
          </button>
          <button type="button" onClick={goIn} disabled={current.level === "district"} aria-label="Zoom in"
            className="grid size-12 place-items-center border-b border-line text-2xl leading-none text-ink hover:bg-frost active:scale-[0.98] disabled:text-ink-faint disabled:hover:bg-transparent">+</button>
          <button type="button" onClick={goOut} disabled={current.level === "region"} aria-label="Zoom out"
            className="grid size-12 place-items-center text-2xl leading-none text-ink hover:bg-frost active:scale-[0.98] disabled:text-ink-faint disabled:hover:bg-transparent">−</button>
        </div>
        {locating === "denied" && (
          <p role="status" className="absolute bottom-12 left-4 z-10 max-w-[60%] rounded-xl bg-frost-raised px-3 py-2 text-sm text-ink shadow-sheet md:left-8">
            Location is off. Showing {current.city ?? REGION_NAME}. You can still zoom and tap places.
          </p>
        )}
      </section>

      <AtlasSheet
        orgs={orgs}
        isDemo={data?.isDemo ?? false}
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
