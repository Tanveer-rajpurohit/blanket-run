import type { MapCluster, OrgStatus } from "@repo/domain";

export interface IceMark extends MapCluster {
  /** Set when one mark is one place. */
  place?: { kind: "point" | "shelter"; status: OrgStatus };
}

const fmt = (n: number) => n.toLocaleString("en-IN");

/** Static artwork only. User text never goes through innerHTML. */
export const LANTERN = `<svg viewBox="0 0 32 40" width="32" height="40" aria-hidden="true">
<path class="l-handle" d="M11 8a5 5 0 0 1 10 0"/>
<rect class="l-cap" x="8.5" y="8" width="15" height="4" rx="1.6"/>
<path class="l-glass" d="M8 12h16l-1.6 18H9.6Z"/>
<path class="l-flame" d="M16 15.5c2.7 2.7 3.5 4.7 3.5 6.3a3.5 3.5 0 0 1-7 0c0-1.6.8-3.6 3.5-6.3Z"/>
<rect class="l-cap" x="9" y="30" width="14" height="3.6" rx="1.6"/>
</svg>`;

export const CRYSTAL = `<svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
<path class="c-hex" d="M18 2.5 31.4 10.25v15.5L18 33.5 4.6 25.75v-15.5Z"/>
<path class="c-flake" d="M18 8.5v19M9.8 13.25l16.4 9.5M26.2 13.25l-16.4 9.5M18 8.5l-2.6 2.6M18 8.5l2.6 2.6M18 27.5l-2.6-2.6M18 27.5l2.6-2.6"/>
</svg>`;

export function describeMark(mark: IceMark): string {
  const parts = [mark.label];
  if (mark.place) parts.push(mark.place.status === "VERIFIED" ? "verified" : "not verified yet");
  if (mark.short) parts.push(`needs ${fmt(mark.short)} items tonight`);
  if (mark.waiting) parts.push(`${fmt(mark.waiting)} items ready to collect`);
  if (!mark.place) parts.push(mark.placeIds.length === 1 ? "1 place" : `${mark.placeIds.length} places`);
  parts.push(mark.place ? "show details" : "zoom in");
  return parts.join(", ");
}

function tagFor(mark: IceMark): { text: string; tone: "warm" | "cool" | "plain" } | null {
  if (mark.short) return { text: `Needs ${fmt(mark.short)}`, tone: "warm" };
  if (mark.place) return mark.waiting ? { text: `${fmt(mark.waiting)} ready`, tone: "cool" } : null;
  if (mark.waiting) return { text: `${fmt(mark.waiting)} ready`, tone: "cool" };
  return { text: mark.placeIds.length === 1 ? "1 place" : `${mark.placeIds.length} places`, tone: "plain" };
}

const span = (className: string, text?: string) => {
  const el = document.createElement("span");
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};

/** Paints one mark into its button. Called again whenever the mark or its state changes. */
export function paintMark(el: HTMLButtonElement, mark: IceMark, state: { selected: boolean; showLabel: boolean }) {
  const p = mark.place;
  const verified = p?.status === "VERIFIED";
  const classes = ["ice-mark"];
  if (!p) classes.push("is-cluster", mark.short ? "is-warm" : "is-cool");
  else if (p.kind === "shelter") classes.push("is-lantern", !verified ? "is-frost" : mark.short ? "is-warm" : "is-lit");
  else classes.push("is-crystal", verified ? "is-verified" : "is-frost");
  if (state.selected) classes.push("is-selected");
  el.className = classes.join(" ");
  el.type = "button";
  el.setAttribute("aria-label", describeMark(mark));
  el.setAttribute("aria-pressed", String(state.selected));

  const glyph = span("ice-mark-glyph");
  if (p) glyph.innerHTML = p.kind === "shelter" ? LANTERN : CRYSTAL;
  else {
    const size = Math.min(64, 40 + mark.placeIds.length * 4);
    glyph.style.setProperty("--disk", `${size}px`);
    glyph.textContent = String(mark.placeIds.length);
  }
  const children: HTMLElement[] = [glyph];
  if (!p || state.showLabel || state.selected) children.push(span("ice-mark-label", mark.label));
  const tag = tagFor(mark);
  if (tag) children.push(span(`ice-mark-tag is-${tag.tone}`, tag.text));
  el.replaceChildren(...children);
}
