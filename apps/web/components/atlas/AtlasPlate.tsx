"use client";
import { useId, useMemo } from "react";
import type { LatLon, MapCluster, OrgStatus, ZoomLevel } from "@repo/domain";
import { fitFrame, graticuleStep, scaleBarKm } from "@/lib/projection";
import { yamuna } from "@/lib/atlas-data";

export interface PlateMark extends MapCluster {
  /** Set at district level, where one mark is one place. */
  place?: { kind: "point" | "shelter"; status: OrgStatus };
}

interface Props {
  width: number;
  height: number;
  level: ZoomLevel;
  marks: PlateMark[];
  selectedId: string | null;
  onActivate: (mark: PlateMark) => void;
  route: { from: LatLon & { id: string }; to: LatLon & { id: string } } | null;
  you: LatLon | null;
}

const fmt = (n: number) => n.toLocaleString("en-IN");
/** Room kept free for the wordmark and breadcrumb at the top of the plate. */
const HEADER = 128;

/** Space under the plate kept for the scale bar and compass. */
const FOOTER = 48;
const GAP = 8;

interface Placed {
  x: number;
  y: number;
  lines: string[];
  fontSize: number;
  /** Half the label width, and how far the mark reaches above and below its point. */
  halfW: number;
  up: number;
  down: number;
  captionY: number;
}

/** Long names go on two lines, split at the space nearest the middle. */
function splitLabel(label: string, maxChars: number): string[] {
  if (label.length <= maxChars) return [label];
  const mid = label.length / 2;
  let best = -1;
  for (let i = 0; i < label.length; i++)
    if (label[i] === " " && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  return best < 0 ? [label] : [label.slice(0, best), label.slice(best + 1)];
}

/**
 * Treats each mark as the box its label covers and pushes overlapping boxes
 * apart along the shorter overlap, keeping them inside the plate and clear of
 * the zoom controls. Marks stay close to their true place.
 */
function layout(items: Placed[], width: number, height: number, controls: { left: number; top: number }) {
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  for (let pass = 0; pass < 60; pass++) {
    let moved = false;
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i]!, b = items[j]!;
        const ox = Math.min(a.x + a.halfW, b.x + b.halfW) - Math.max(a.x - a.halfW, b.x - b.halfW) + GAP;
        const oy = Math.min(a.y + a.down, b.y + b.down) - Math.max(a.y - a.up, b.y - b.up) + GAP;
        if (ox <= 0 || oy <= 0) continue;
        if (ox < oy) {
          const s = a.x <= b.x ? 1 : -1;
          a.x -= (s * ox) / 2;
          b.x += (s * ox) / 2;
        } else {
          const s = a.y <= b.y ? 1 : -1;
          a.y -= (s * oy) / 2;
          b.y += (s * oy) / 2;
        }
        moved = true;
      }
    for (const m of items) {
      m.x = clamp(m.x, m.halfW + GAP, width - m.halfW - GAP);
      m.y = clamp(m.y, HEADER + m.up, height - FOOTER - m.down);
      if (m.x + m.halfW > controls.left && m.y + m.down > controls.top) m.x = Math.max(m.halfW + GAP, controls.left - m.halfW);
    }
    if (!moved) break;
  }
  return items;
}

/** A gentle arc between two points, like a hand-drawn route. */
function bowedPath(a: { x: number; y: number }, b: { x: number; y: number }) {
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const bow = Math.min(60, len * 0.2);
  return `M${a.x} ${a.y} Q ${mx - (dy / len) * bow} ${my + (dx / len) * bow} ${b.x} ${b.y}`;
}

function caption(mark: MapCluster): { text: string; color: string } {
  if (mark.short) return { text: `${fmt(mark.short)} short`, color: "var(--ember)" };
  if (mark.waiting) return { text: `${fmt(mark.waiting)} waiting`, color: "var(--glacier)" };
  const n = mark.placeIds.length;
  return { text: n === 1 ? "1 place" : `${n} places`, color: "var(--ink-muted)" };
}

function describe(mark: PlateMark): string {
  const parts = [mark.label];
  if (mark.place) parts.push(mark.place.status === "VERIFIED" ? "verified" : "not verified");
  if (mark.short) parts.push(`${fmt(mark.short)} items short`);
  if (mark.waiting) parts.push(`${fmt(mark.waiting)} items waiting`);
  if (!mark.place) parts.push(mark.placeIds.length === 1 ? "1 place" : `${mark.placeIds.length} places`);
  parts.push(mark.place ? "Show details" : "Zoom in");
  return parts.join(", ");
}

/** Shelter: a small lantern. Drop point: a triangle. Unverified: dashed outline. */
function PlaceGlyph({ kind, status, short }: { kind: "point" | "shelter"; status: OrgStatus; short: number }) {
  const verified = status === "VERIFIED";
  const dash = verified ? undefined : "3 3";
  if (kind === "shelter")
    return (
      <g>
        <path d="M-7 -14h14M-4 -14v-3h8v3" stroke="var(--ink)" strokeWidth={1.5} fill="none" />
        <rect x={-9} y={-14} width={18} height={22} rx={3}
          fill={verified && short > 0 ? "var(--ember)" : "var(--frost-raised)"}
          stroke={verified ? "var(--ink)" : "var(--ink-faint)"} strokeWidth={1.5} strokeDasharray={dash} />
        <path d="M-9 -4h18" stroke={verified && short > 0 ? "var(--frost-raised)" : "var(--line)"} strokeWidth={1} />
      </g>
    );
  return (
    <path d="M0 -15 L12 7 L-12 7 Z"
      fill={verified ? "var(--glacier)" : "var(--frost-raised)"}
      stroke={verified ? "var(--ink)" : "var(--ink-faint)"} strokeWidth={1.5} strokeDasharray={dash} strokeLinejoin="round" />
  );
}

export default function AtlasPlate({ width, height, level, marks, selectedId, onActivate, route, you }: Props) {
  const ids = useId();
  const frame = useMemo(() => {
    // Fit the places into the area under the header chrome, then shift down.
    const inner = fitFrame(marks.length ? marks : [{ lat: 28.6139, lon: 77.209 }], width, height - HEADER, level === "district" ? 0.2 : 0.16, level === "region" ? 30 : 6);
    const span = inner.bounds.maxLat - inner.bounds.minLat;
    const latPerUnit = span / (height - HEADER);
    return {
      ...inner,
      project: (p: LatLon) => { const q = inner.project(p); return { x: q.x, y: q.y + HEADER }; },
      bounds: { ...inner.bounds, maxLat: inner.bounds.maxLat + latPerUnit * HEADER },
    };
  }, [marks, width, height, level]);
  const { bounds, project } = frame;
  const step = graticuleStep(bounds.maxLat - bounds.minLat);
  const lats: number[] = [];
  for (let v = Math.ceil(bounds.minLat / step) * step; v < bounds.maxLat; v += step) lats.push(v);
  const lons: number[] = [];
  for (let v = Math.ceil(bounds.minLon / step) * step; v < bounds.maxLon; v += step) lons.push(v);
  const river = yamuna.map(([lat, lon]) => project({ lat, lon }));
  const riverPath = river.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const barKm = scaleBarKm(frame.kmPerUnit);
  const barUnits = barKm / frame.kmPerUnit;
  const decimals = step < 0.1 ? 2 : 1;
  const compact = width < 640;
  const positions = layout(
    marks.map((m) => {
      const fontSize = compact ? 13 : level === "district" ? 15 : 16;
      const lines = splitLabel(m.label, compact ? 14 : 22);
      const labelY = m.place ? 32 : 38;
      const lastLineY = labelY + (lines.length - 1) * fontSize * 1.15;
      const hasCaption = !m.place || m.short > 0;
      const captionY = lastLineY + 18;
      const longest = Math.max(...lines.map((l) => l.length));
      return {
        ...project(m),
        lines,
        fontSize,
        halfW: Math.max(26, (longest * fontSize * 0.64) / 2),
        up: 30,
        down: (hasCaption ? captionY : lastLineY) + 6,
        captionY,
      };
    }),
    width,
    height,
    { left: width - (width >= 768 ? 32 : 16) - 56, top: height - 48 - 148 - GAP },
  );
  // The route joins marks where they are drawn, which may be nudged from the true point.
  const drawnAt = (p: LatLon & { id: string }) => {
    const i = marks.findIndex((m) => m.placeIds.includes(p.id));
    return i >= 0 ? positions[i]! : project(p);
  };
  const routePts = route ? [drawnAt(route.from), drawnAt(route.to)] : null;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height="100%" role="group" aria-label="Winter map" className="block select-none">
      <defs>
        <pattern id={`${ids}-snow`} width={14} height={14} patternUnits="userSpaceOnUse">
          <circle cx={2} cy={3} r={0.8} fill="var(--line)" />
          <circle cx={9} cy={10} r={0.6} fill="var(--line)" />
        </pattern>
        <pattern id={`${ids}-hatch`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <path d="M0 0v6" stroke="var(--glacier)" strokeWidth={0.8} opacity={0.5} />
        </pattern>
      </defs>

      <rect width={width} height={height} fill="var(--frost)" />
      <rect width={width} height={height} fill={`url(#${ids}-snow)`} />

      <g aria-hidden="true">
        {lats.map((v) => {
          const y = project({ lat: v, lon: bounds.minLon }).y;
          return (
            <g key={`lat${v}`}>
              <line x1={0} x2={width} y1={y} y2={y} stroke="var(--line)" strokeWidth={0.75} />
              {y > HEADER + 16 && y < height - 96 && !positions.some((m) => m.x - m.halfW < 96 && y - 18 < m.y + m.down && y > m.y - m.up) && <text x={12} y={y - 6} fontSize={12} fill="var(--ink-faint)" className="font-sans tabular-nums">{v.toFixed(decimals)}° N</text>}
            </g>
          );
        })}
        {lons.map((v) => {
          const x = project({ lat: bounds.minLat, lon: v }).x;
          return <line key={`lon${v}`} x1={x} x2={x} y1={0} y2={height} stroke="var(--line)" strokeWidth={0.75} />;
        })}

        <path d={riverPath} stroke="var(--glacier-tint)" strokeWidth={level === "region" ? 10 : 22} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d={riverPath} stroke={`url(#${ids}-hatch)`} strokeWidth={level === "region" ? 10 : 22} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path id={`${ids}-river`} d={riverPath} stroke="var(--glacier)" strokeWidth={1} fill="none" opacity={0.6} />
        <text fontSize={level === "region" ? 13 : 16} fill="var(--glacier)" letterSpacing="0.3em" className="font-atlas">
          <textPath href={`#${ids}-river`} startOffset="22%">Yamuna</textPath>
        </text>
      </g>

      {routePts && (
        <path
          key={`${routePts[0]!.x}-${routePts[1]!.x}`}
          d={bowedPath(routePts[0]!, routePts[1]!)}
          stroke="var(--ink)" strokeWidth={2} fill="none" strokeLinecap="round" strokeDasharray="1 7"
          pathLength={600}
          style={{ animation: "ink-route 900ms var(--ease-out-expo) both", ["--route-length" as string]: 600 }}
          aria-hidden="true"
        />
      )}

      {you && (() => {
        const p = project(you);
        return (
          <g transform={`translate(${p.x} ${p.y})`} aria-label="You are here" role="img">
            <circle r={7} fill="var(--ink)" />
            <circle r={12} fill="none" stroke="var(--ink)" strokeWidth={1} />
          </g>
        );
      })()}

      {marks.map((mark, i) => {
        const pos = positions[i]!;
        const { x, y } = pos;
        const selected = mark.id === selectedId;
        const activate = () => onActivate(mark);
        return (
          <g key={mark.id} transform={`translate(${x} ${y})`} role="button" tabIndex={0} aria-label={describe(mark)} aria-pressed={selected}
            onClick={activate}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); activate(); } }}
            className="cursor-pointer outline-none [&:focus-visible>.ring]:stroke-[var(--ember)]">
            <circle r={30} fill="transparent" />
            <circle className="ring" r={mark.place ? 21 : selected ? 26 : 24} fill="none" stroke={selected ? "var(--ink)" : "transparent"} strokeWidth={2} />
            {mark.place ? (
              <PlaceGlyph kind={mark.place.kind} status={mark.place.status} short={mark.short} />
            ) : (
              <>
                <circle r={20} fill="var(--frost-raised)" stroke="var(--ink)" strokeWidth={1.5} />
                <text textAnchor="middle" dy="0.35em" fontSize={16} fontWeight={800} fill="var(--ink)" className="font-sans tabular-nums">
                  {mark.placeIds.length}
                </text>
              </>
            )}
            <text textAnchor="middle" y={mark.place ? 32 : 38} fontSize={pos.fontSize} fill="var(--ink)" letterSpacing="0.06em"
              className="font-atlas" paintOrder="stroke" stroke="var(--frost)" strokeWidth={4} strokeLinejoin="round">
              {pos.lines.map((line, n) => (
                <tspan key={line} x={0} dy={n ? "1.15em" : 0}>{line}</tspan>
              ))}
            </text>
            {(!mark.place || mark.short > 0) && (
              <text textAnchor="middle" y={pos.captionY} fontSize={13} fontWeight={700} fill={caption(mark).color} className="font-sans tabular-nums"
                paintOrder="stroke" stroke="var(--frost)" strokeWidth={4}>
                {caption(mark).text}
              </text>
            )}
          </g>
        );
      })}

      <g transform={`translate(16 ${height - 28})`} aria-hidden="true">
        <path d={`M0 0v8h${barUnits}v-8`} stroke="var(--ink)" strokeWidth={1.25} fill="none" />
        <text x={barUnits + 8} y={9} fontSize={12} fill="var(--ink-muted)" className="font-sans tabular-nums">{barKm} km</text>
      </g>
      <g transform={`translate(${16 + barUnits + 72} ${height - 20})`} aria-hidden="true">
        <path d="M0 -14 L5 4 L0 0 L-5 4 Z" fill="var(--ink)" />
        <text x={10} y={2} fontSize={13} fill="var(--ink)" className="font-atlas">N</text>
      </g>
    </svg>
  );
}
