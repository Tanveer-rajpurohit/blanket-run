import { useId } from "react";
import type { ItemKind, ItemSize } from "@repo/domain";

/*
 * Flat isometric illustrations drawn in code, so every card has a picture
 * without stock photos. A place's id seeds its variant, so the same place
 * always looks the same and neighbouring cards look different.
 */

type P = [number, number];
const COS = 0.866;
const iso = (x: number, y: number, z: number, cx = 200, cy = 212): P => [cx + (x - y) * COS, cy + (x + y) * 0.5 - z];
const pts = (ps: P[]) => ps.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(" ");

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
const pick = <T,>(list: readonly T[], seed: number, salt: number) => list[(seed >>> salt) % list.length]!;

/** A box's three visible faces: top, left (y = y + d), right (x = x + w). */
function Box({ x, y, z, w, d, h, top, left, right, stroke }: { x: number; y: number; z: number; w: number; d: number; h: number; top: string; left: string; right: string; stroke?: string }) {
  const s = stroke ? { stroke, strokeWidth: 1, strokeLinejoin: "round" as const } : {};
  return (
    <g {...s}>
      <polygon points={pts([iso(x, y + d, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x, y + d, z + h)])} fill={left} />
      <polygon points={pts([iso(x + w, y, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x + w, y, z + h)])} fill={right} />
      <polygon points={pts([iso(x, y, z + h), iso(x + w, y, z + h), iso(x + w, y + d, z + h), iso(x, y + d, z + h)])} fill={top} />
    </g>
  );
}

const flakes = (seed: number, n: number) =>
  Array.from({ length: n }, (_, i) => {
    const r = hash(`${seed}:${i}`);
    return <circle key={i} cx={20 + (r % 360)} cy={14 + ((r >>> 9) % 120)} r={1.2 + ((r >>> 17) % 3) * 0.6} fill="#fff" opacity={0.9} />;
  });

const WALLS = [
  ["#E4D3BC", "#CDB89C"],
  ["#D3DEE6", "#B5C6D2"],
  ["#E8D2C4", "#D0B4A2"],
  ["#D7E2D8", "#B9CBBC"],
] as const;
const GROUNDS = ["#E6F0F7", "#EEF3F6", "#E9EFF4", "#E8F1F0"] as const;

export type PlaceArtState = "warm" | "lit" | "frost";

/** A night shelter: snowed roof, windows lit warm when it's short of items tonight. */
function Shelter({ seed, state, glowId }: { seed: number; state: PlaceArtState; glowId: string }) {
  const [wall, wallDark] = pick(WALLS, seed, 3);
  const tall = seed % 3 === 0;
  const h = tall ? 92 : 64;
  const glow = state === "warm" ? "#F0B37E" : state === "lit" ? "#F6D9A8" : "#DCE6EC";
  const x = -64, y = -46, w = 128, d = 92, rh = 38;
  const ridgeY = y + d / 2;
  const rows = tall ? [20, 56] : [22];
  return (
    <g>
      {state === "warm" && <circle cx={200} cy={150} r={120} fill={`url(#${glowId})`} />}
      <Box x={x} y={y} z={0} w={w} d={d} h={h} top={wall} left={wall} right={wallDark} />
      {/* roof: back plane, front plane, gable end; snow-white with a blue eave */}
      <polygon points={pts([iso(x - 6, y - 6, h), iso(x + w + 6, y - 6, h), iso(x + w + 6, ridgeY, h + rh), iso(x - 6, ridgeY, h + rh)])} fill="#F4F8FB" />
      <polygon points={pts([iso(x - 6, ridgeY, h + rh), iso(x + w + 6, ridgeY, h + rh), iso(x + w + 6, y + d + 6, h), iso(x - 6, y + d + 6, h)])} fill="#FFFFFF" stroke="#C7D6E0" strokeWidth={1} />
      <polygon points={pts([iso(x + w, y, h), iso(x + w, ridgeY, h + rh - 4), iso(x + w, y + d, h)])} fill={wallDark} />
      <polyline points={pts([iso(x - 6, y + d + 6, h), iso(x + w + 6, y + d + 6, h)])} stroke="#9FB8C8" strokeWidth={3} strokeLinecap="round" />
      {/* chimney and smoke */}
      <Box x={x + 24} y={ridgeY - 4} z={h + rh - 18} w={14} d={14} h={34} top="#B5C6D2" left="#C9D6DF" right="#A5B7C4" />
      <path d={`M${iso(x + 31, ridgeY + 3, h + rh + 20).join(" ")} q -10 -14 2 -24 q 12 -10 0 -24`} fill="none" stroke="#C9D6DF" strokeWidth={4} strokeLinecap="round" opacity={0.8} />
      {/* windows on the front (left) face, door in the middle */}
      {rows.flatMap((zr) =>
        [12, 40, 84, 108].map((u) => (
          <polygon key={`${zr}-${u}`} points={pts([iso(x + u, y + d + 0.5, zr), iso(x + u + 14, y + d + 0.5, zr), iso(x + u + 14, y + d + 0.5, zr + 20), iso(x + u, y + d + 0.5, zr + 20)])} fill={glow} stroke="#8FA6B5" strokeWidth={1} />
        )),
      )}
      <polygon points={pts([iso(x + 58, y + d + 0.5, 0), iso(x + 74, y + d + 0.5, 0), iso(x + 74, y + d + 0.5, 34), iso(x + 58, y + d + 0.5, 34)])} fill={state === "frost" ? "#B5C6D2" : "#6F5A48"} />
      {/* windows on the side (right) face */}
      {rows.map((zr) => (
        <polygon key={`s${zr}`} points={pts([iso(x + w + 0.5, y + 34, zr), iso(x + w + 0.5, y + 54, zr), iso(x + w + 0.5, y + 54, zr + 20), iso(x + w + 0.5, y + 34, zr + 20)])} fill={glow} stroke="#8FA6B5" strokeWidth={1} />
      ))}
      {/* snow drifts against the walls */}
      <ellipse cx={iso(x + 20, y + d + 10, 0)[0]} cy={iso(x + 20, y + d + 10, 0)[1]} rx={34} ry={9} fill="#fff" />
      <ellipse cx={iso(x + w + 10, y + 30, 0)[0]} cy={iso(x + w + 10, y + 30, 0)[1]} rx={30} ry={8} fill="#fff" />
    </g>
  );
}

const BLANKETS = ["#9FC6DC", "#F0B37E", "#A9CBB7", "#E7B7A8", "#5F7F98", "#F4E3B5"] as const;
const shade = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${c(n >> 16)} ${c((n >> 8) & 255)} ${c(n & 255)})`;
};

/** A drop point: a wooden crate with folded blankets stacked on it. */
function DropPoint({ seed, state }: { seed: number; state: PlaceArtState }) {
  const layers = 3 + (seed % 3);
  return (
    <g opacity={state === "frost" ? 0.7 : 1}>
      <Box x={-62} y={-44} z={0} w={124} d={88} h={56} top="#D9B98F" left="#C9A273" right="#B38B5E" />
      {[12, 28, 44].map((z) => (
        <polyline key={z} points={pts([iso(-62, 44.5, z), iso(62, 44.5, z)])} stroke="#A57F55" strokeWidth={1.4} />
      ))}
      {Array.from({ length: layers }, (_, i) => {
        const col = pick(BLANKETS, seed, i * 4 + 1);
        const off = ((seed >>> (i * 3)) % 9) - 4;
        return (
          <g key={i}>
            <Box x={-52 + off} y={-36} z={56 + i * 15} w={104} d={72} h={15} top={shade(col, 1.06)} left={col} right={shade(col, 0.85)} />
            <polyline points={pts([iso(-52 + off, 36.5, 56 + i * 15 + 7.5), iso(52 + off, 36.5, 56 + i * 15 + 7.5)])} stroke={shade(col, 0.78)} strokeWidth={1} strokeDasharray="3 4" />
          </g>
        );
      })}
      <ellipse cx={iso(-70, 50, 0)[0]} cy={iso(-70, 50, 0)[1]} rx={28} ry={7} fill="#fff" />
    </g>
  );
}

export function PlaceArt({ id, kind, state, label }: { id: string; kind: "shelter" | "point"; state: PlaceArtState; label: string }) {
  const seed = hash(id);
  const ground = pick(GROUNDS, seed, 7);
  // One gradient per card: ids must be unique in the page.
  const glowId = `glow-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <div className="aspect-[4/3] w-full overflow-hidden" style={{ background: ground }}>
      <svg viewBox="0 0 400 300" role="img" aria-label={label} className="size-full transition-transform duration-300 motion-safe:group-hover:scale-[1.03] motion-reduce:transition-none">
        <defs>
          <radialGradient id={glowId}>
            <stop offset="0" stopColor="#F0B37E" stopOpacity={0.55} />
            <stop offset="1" stopColor="#F0B37E" stopOpacity={0} />
          </radialGradient>
        </defs>
        <ellipse cx={200} cy={250} rx={150} ry={26} fill="#fff" opacity={0.85} />
        {kind === "shelter" ? <Shelter seed={seed} state={state} glowId={glowId} /> : <DropPoint seed={seed} state={state} />}
        {flakes(seed, 14)}
        {state === "frost" && <rect width={400} height={300} fill="#F2F7FA" opacity={0.35} />}
      </svg>
    </div>
  );
}

const ITEM_GROUND: Record<string, string> = {
  "blanket:adult": "#E6F0F7",
  "blanket:kids": "#F7EDE4",
  "jacket:adult": "#E8F1F0",
  "jacket:kids": "#F4F0E2",
};

function Jacket({ kids }: { kids: boolean }) {
  const body = kids ? "#F0B37E" : "#5F7F98";
  const dark = kids ? "#D99862" : "#4A677E";
  return (
    <g transform={kids ? "translate(200 160) scale(.82) translate(-200 -160)" : undefined}>
      {kids && <path d="M172 92 Q200 40 228 92 Z" fill={dark} />}
      <path d="M150 95 L185 80 Q200 96 215 80 L250 95 L288 122 L304 206 L274 214 L262 152 L262 240 L138 240 L138 152 L126 214 L96 206 L112 122 Z" fill={body} stroke={dark} strokeWidth={2} strokeLinejoin="round" />
      {[124, 152, 180, 208].map((y) => <path key={y} d={`M140 ${y} H260`} stroke={dark} strokeWidth={2} opacity={0.7} />)}
      {[150, 178].map((y) => <path key={`s${y}`} d={`M${118 + (y - 150) * 0.1} ${y} l-14 4 M${282 - (y - 150) * 0.1} ${y} l14 4`} stroke={dark} strokeWidth={2} opacity={0.7} />)}
      <path d="M200 92 V240" stroke="#F4F8FB" strokeWidth={3} />
      <path d="M185 80 Q200 102 215 80" fill="none" stroke={dark} strokeWidth={4} strokeLinecap="round" />
    </g>
  );
}

function BlanketStack({ kids }: { kids: boolean }) {
  const cols = kids ? ["#E7B7A8", "#F4E3B5", "#A9CBB7"] : ["#5F7F98", "#9FC6DC", "#F0B37E", "#A9CBB7"];
  const s = kids ? 0.82 : 1;
  return (
    <g transform={`translate(0 ${kids ? 14 : 0})`}>
      {cols.map((c, i) => (
        <g key={i}>
          <Box x={-70 * s + (i % 2) * 6} y={-48 * s} z={i * 18 * s} w={140 * s} d={96 * s} h={18 * s} top={shade(c, 1.06)} left={c} right={shade(c, 0.85)} />
          <polyline points={pts([iso(-70 * s + (i % 2) * 6, 48 * s + 0.5, (i * 18 + 9) * s), iso(70 * s + (i % 2) * 6, 48 * s + 0.5, (i * 18 + 9) * s)])} stroke={shade(c, 0.75)} strokeWidth={1.2} strokeDasharray="4 4" />
        </g>
      ))}
      {kids && [[-30, 20], [10, -10], [30, 30]].map(([u, v], i) => {
        const [cx, cy] = iso(u!, v!, 3 * 18 * s);
        return <circle key={i} cx={cx} cy={cy} r={5} fill="#fff" opacity={0.9} />;
      })}
    </g>
  );
}

export function ItemArt({ kind, size, className = "" }: { kind: ItemKind; size: ItemSize; className?: string }) {
  const kids = size === "kids";
  return (
    <div className={`overflow-hidden ${className}`} style={{ background: ITEM_GROUND[`${kind}:${size}`] }}>
      <svg viewBox="0 0 400 300" aria-hidden="true" className="size-full transition-transform duration-300 motion-safe:group-hover:scale-[1.04] motion-reduce:transition-none">
        <ellipse cx={200} cy={252} rx={130} ry={14} fill="#14212B" opacity={0.06} />
        {kind === "jacket" ? <Jacket kids={kids} /> : <BlanketStack kids={kids} />}
      </svg>
    </div>
  );
}

export type RoleArtKind = "donor" | "driver" | "org" | "team";

function Van() {
  return (
    <g>
      <Box x={-78} y={-34} z={16} w={104} d={68} h={74} top="#FFFFFF" left="#EEF4F8" right="#D3E1EA" stroke="#B9CCD8" />
      <Box x={-74} y={-30} z={90} w={96} d={60} h={6} top="#FFFFFF" left="#F4F8FB" right="#E3EDF3" />
      <Box x={26} y={-34} z={16} w={46} d={68} h={50} top="#2B6584" left="#1F5F8B" right="#174A6D" />
      <polygon points={pts([iso(34, 34.5, 40), iso(62, 34.5, 40), iso(62, 34.5, 60), iso(34, 34.5, 60)])} fill="#CFE3EE" />
      <polygon points={pts([iso(72.5, -24, 40), iso(72.5, 24, 40), iso(72.5, 24, 60), iso(72.5, -24, 60)])} fill="#CFE3EE" />
      {[[-52, 34], [44, 34]].map(([x, y]) => {
        const [cx, cy] = iso(x!, y!, 12);
        return <g key={x}><ellipse cx={cx} cy={cy} rx={14} ry={14} fill="#33424D" /><ellipse cx={cx} cy={cy} rx={6} ry={6} fill="#C9D6DF" /></g>;
      })}
      {(() => {
        const [cx, cy] = iso(-26, 34.5, 54);
        return <g><circle cx={cx} cy={cy} r={15} fill="#1F5F8B" /><path d={`M${cx} ${cy - 9}v18M${cx - 8} ${cy - 4.5}l16 9M${cx + 8} ${cy - 4.5}l-16 9`} stroke="#fff" strokeWidth={2} strokeLinecap="round" /></g>;
      })()}
      <path d={`M${iso(90, 10, 6).join(" ")} l26 13 M${iso(96, -14, 6).join(" ")} l22 11`} stroke="#B9CCD8" strokeWidth={3} strokeLinecap="round" opacity={0.7} />
    </g>
  );
}

/** An open donation box with folded blankets standing in it. */
function DonationBox() {
  const X = 62, Y = 46, H = 74;
  const face = (ps: P[], fill: string, stroke = "#A97F52") => <polygon points={pts(ps)} fill={fill} stroke={stroke} strokeWidth={1} strokeLinejoin="round" />;
  const folds = [
    { x: -56, top: 104, c: "#9FC6DC" },
    { x: -20, top: 116, c: "#F0B37E" },
    { x: 16, top: 98, c: "#A9CBB7" },
  ];
  return (
    <g>
      {/* back flaps, standing up behind the box */}
      {face([iso(-X, -Y, H), iso(X, -Y, H), iso(X, -Y - 14, H + 34), iso(-X, -Y - 14, H + 34)], "#E2BE93")}
      {face([iso(-X, -Y, H), iso(-X, Y, H), iso(-X - 14, Y, H + 34), iso(-X - 14, -Y, H + 34)], "#D9B285")}
      {/* inside of the box */}
      {face([iso(-X, -Y, H), iso(X, -Y, H), iso(X, Y, H), iso(-X, Y, H)], "#8F6A42")}
      {folds.map((f) => (
        <g key={f.x}>
          <Box x={f.x} y={-38} z={H - 30} w={34} d={76} h={f.top - (H - 30)} top={shade(f.c, 1.08)} left={f.c} right={shade(f.c, 0.84)} />
          <polyline points={pts([iso(f.x + 17, -38, f.top + 0.5), iso(f.x + 17, 38, f.top + 0.5)])} stroke={shade(f.c, 0.72)} strokeWidth={1.2} strokeDasharray="4 4" fill="none" />
        </g>
      ))}
      {/* front walls hide the lower half of the blankets */}
      {face([iso(-X, Y, 0), iso(X, Y, 0), iso(X, Y, H), iso(-X, Y, H)], "#D6AC7B")}
      {face([iso(X, -Y, 0), iso(X, Y, 0), iso(X, Y, H), iso(X, -Y, H)], "#BE9262")}
      {/* tape and a shipping label */}
      <polygon points={pts([iso(-8, Y + 0.5, 0), iso(8, Y + 0.5, 0), iso(8, Y + 0.5, H), iso(-8, Y + 0.5, H)])} fill="#E8CBA4" opacity={0.85} />
      <polygon points={pts([iso(X + 0.5, -24, 22), iso(X + 0.5, 20, 22), iso(X + 0.5, 20, 50), iso(X + 0.5, -24, 50)])} fill="#FBF8F2" />
      {[30, 37, 44].map((z, i) => (
        <polyline key={z} points={pts([iso(X + 1, -18, z), iso(X + 1, i === 2 ? 0 : 14, z)])} stroke="#B7C6D1" strokeWidth={2} strokeLinecap="round" />
      ))}
      {/* front flaps, folded open */}
      {face([iso(-X, Y, H), iso(X, Y, H), iso(X, Y + 30, H - 18), iso(-X, Y + 30, H - 18)], "#E5C397")}
      {face([iso(X, -Y, H), iso(X, Y, H), iso(X + 30, Y, H - 18), iso(X + 30, -Y, H - 18)], "#CFA474")}
    </g>
  );
}

function Clipboard() {
  const line = (v: number, len: number) => pts([iso(-44, v, 8), iso(-44 + len, v, 8)]);
  const tick = (v: number) => `M${iso(-62, v - 3, 8).join(" ")} L${iso(-56, v + 3, 8).join(" ")} L${iso(-50, v - 9, 8).join(" ")}`;
  return (
    <g>
      <Box x={-76} y={-96} z={0} w={152} d={192} h={8} top="#FFFFFF" left="#E3EDF3" right="#D3E1EA" stroke="#B9CCD8" />
      <Box x={-30} y={-104} z={8} w={60} d={20} h={10} top="#9FB8C8" left="#8FA6B5" right="#7D93A2" />
      {[-60, -24, 12, 48].map((v, i) => (
        <g key={v}>
          <path d={tick(v)} fill="none" stroke={i < 3 ? "#2E6B4F" : "#C9D6DF"} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
          <polyline points={line(v, i % 2 ? 80 : 104)} stroke="#B9CCD8" strokeWidth={3} strokeLinecap="round" />
        </g>
      ))}
    </g>
  );
}

const ROLE_GROUND: Record<RoleArtKind, string> = { donor: "#F7EDE4", driver: "#E6F0F7", org: "#E8F1F0", team: "#F4F0E2" };

/** Illustration for a kind of account on the sign-in and sign-up screens. */
export function RoleArt({ role, className = "" }: { role: RoleArtKind; className?: string }) {
  const glowId = `role-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <div className={`overflow-hidden ${className}`} style={{ background: ROLE_GROUND[role] }}>
      <svg viewBox="0 0 400 300" aria-hidden="true" className="size-full transition-transform duration-300 motion-safe:group-hover:scale-[1.04] motion-reduce:transition-none">
        <defs>
          <radialGradient id={glowId}>
            <stop offset="0" stopColor="#F0B37E" stopOpacity={0.55} />
            <stop offset="1" stopColor="#F0B37E" stopOpacity={0} />
          </radialGradient>
        </defs>
        <ellipse cx={200} cy={252} rx={140} ry={16} fill="#14212B" opacity={0.06} />
        {role === "donor" && <DonationBox />}
        {role === "driver" && <Van />}
        {role === "org" && <Shelter seed={7} state="warm" glowId={glowId} />}
        {role === "team" && <Clipboard />}
      </svg>
    </div>
  );
}
