/** What's worth telling this account about, worked out from what the app has already loaded. */
import { distanceKm, type LatLon } from "@repo/domain";
import { clockWords, countsWords, firstName } from "@/lib/demo/labels";
import type { DemoState, Offer, Session, Speaker } from "@/lib/demo/store";
import { itemWords } from "@/lib/words";

export interface Notice {
  /** Changes when the thing changes, so a new state counts as unread again. */
  id: string;
  group: "Messages" | "Updates" | "Needed near you";
  title: string;
  detail?: string;
  href: string;
  at?: string;
}

/** How far "near you" reaches. */
const NEAR_KM = 10;
const MAX_NEARBY = 4;
const MAX_THREADS = 10;

type Data = Pick<DemoState, "orgs" | "offers" | "runs" | "messages">;

const speakerOf = (s: Session): Speaker => (s.role === "volunteer" ? "driver" : s.role);
const isMine = (s: Session, o: Offer) =>
  (s.role === "donor" && o.donorId === s.id) || (s.role === "org" && o.orgId === s.orgId) || (s.role === "volunteer" && o.pickup?.driverId === s.id);
const liveRun = (status: string) => status === "CLAIMED" || status === "PICKED_UP" || status === "NEEDS_REVIEW";

/** The chats this account is part of, and where each one is read. */
export function myThreads(s: Session, { orgs, offers, runs }: Data): { thread: string; href: string }[] {
  const home = { donor: "/me", volunteer: "/me/runs", org: "/org", coordinator: "/admin" }[s.role];
  const chats = [
    ...offers.filter((o) => isMine(s, o) && (o.status === "ACCEPTED" || o.status === "RECEIVED")).map((o) => `offer:${o.id}`),
    ...runs.filter((r) => liveRun(r.status) && (r.volunteerId === s.id || (s.role === "org" && (r.shelterId === s.orgId || r.pointId === s.orgId)))).map((r) => `run:${r.id}`),
    ...(s.role === "coordinator" ? orgs.filter((o) => o.status === "PENDING" || o.status === "REJECTED").map((o) => `review:${o.id}`) : []),
    ...(s.role === "org" && orgs.some((o) => o.id === s.orgId && o.status !== "VERIFIED") ? [`review:${s.orgId}`] : []),
  ];
  return chats.slice(0, MAX_THREADS).map((thread) => ({ thread, href: home }));
}

function messageNotices(s: Session, data: Data): Notice[] {
  return myThreads(s, data).flatMap(({ thread, href }) => {
    const last = data.messages.filter((m) => m.thread === thread).at(-1);
    if (!last || last.from === speakerOf(s)) return [];
    return [{ id: `msg:${thread}:${last.at}`, group: "Messages" as const, title: `Message from ${last.author}`, detail: last.text, href, at: last.at }];
  });
}

function offerNotice(s: Session, o: Offer, place: string): Omit<Notice, "id" | "group" | "at"> | null {
  const items = countsWords(o.items);
  if (s.role === "org") {
    if (o.status === "OFFERED") return { title: `${firstName(o.donorName)} offers ${items}`, detail: "Accept or decline.", href: "/org" };
    if (o.status === "ACCEPTED" && o.pickup?.driverName) return { title: `${firstName(o.pickup.driverName)} is bringing ${items}`, href: "/org" };
    return null;
  }
  if (s.role === "donor") {
    if (o.pickup?.collectedAt && o.status === "ACCEPTED") return { title: `${items} collected`, detail: `On the way to ${place}.`, href: "/me" };
    if (o.pickup?.driverName && o.status === "ACCEPTED") return { title: `${firstName(o.pickup.driverName)} will collect your ${items}`, href: "/me" };
    if (o.status === "ACCEPTED") return { title: `${place} accepted your offer`, detail: items, href: "/me" };
    if (o.status === "DECLINED") return { title: `${place} couldn't take your offer`, detail: o.declineReason ?? items, href: "/me" };
    if (o.status === "RECEIVED") return { title: `${place} received your ${items}`, detail: "Thank you.", href: "/me" };
  }
  return null;
}

function updateNotices(s: Session, { orgs, offers, runs }: Data): Notice[] {
  const name = (id: string) => orgs.find((o) => o.id === id)?.name ?? "The place";
  const out: Notice[] = offers.filter((o) => isMine(s, o)).flatMap((o) => {
    const notice = offerNotice(s, o, name(o.orgId));
    const stage = `${o.status}:${o.pickup?.driverId ?? ""}:${o.pickup?.collectedAt ?? ""}`;
    return notice ? [{ ...notice, id: `offer:${o.id}:${stage}`, group: "Updates" as const, at: o.history.at(-1)?.at }] : [];
  });
  if (s.role === "org") {
    for (const r of runs.filter((r) => r.shelterId === s.orgId && liveRun(r.status)))
      out.push({ id: `run:${r.id}:${r.status}`, group: "Updates", title: `${firstName(r.volunteerName)} is bringing ${r.qty} ${itemWords(r.kind, r.size, r.qty)}`, detail: r.status === "PICKED_UP" ? "On the way now." : `Picking up from ${name(r.pointId)}.`, href: "/org", at: r.history.at(-1)?.at });
    const mine = orgs.find((o) => o.id === s.orgId);
    // A drop point only loads runs coming to it, so a driver taking its stock shows as the reserved count.
    for (const line of mine?.stock.filter((l) => l.reserved > 0) ?? [])
      out.push({ id: `reserved:${line.kind}:${line.size}:${line.reserved}`, group: "Updates", title: `A driver is coming for ${line.reserved} ${itemWords(line.kind, line.size, line.reserved)}`, detail: "Keep them ready to hand over.", href: "/org" });
    if (mine?.status === "REJECTED") out.push({ id: `org:${mine.id}:REJECTED`, group: "Updates", title: "The reviewer asked for changes", detail: mine.reviewNote, href: "/org" });
  }
  if (s.role === "coordinator")
    for (const o of orgs.filter((o) => o.status === "PENDING"))
      out.push({ id: `org:${o.id}:PENDING:${o.submittedAt ?? ""}`, group: "Updates", title: `${o.name} is waiting for review`, href: "/admin", at: o.submittedAt });
  return out;
}

/** Open needs for donors and drivers, and pickups waiting for a driver, closest first. */
function nearbyNotices(s: Session, { orgs, offers }: Data, where: LatLon | null): Notice[] {
  if (s.role !== "donor" && s.role !== "volunteer") return [];
  const needs = orgs.flatMap((o) => {
    const km = where ? distanceKm(where, o) : undefined;
    if (km !== undefined && km > NEAR_KM) return [];
    return o.needs.filter((n) => n.open > 0).map((n) => ({
      km,
      neededBy: n.neededBy,
      notice: {
        id: `need:${n.id}:${n.total}`,
        group: "Needed near you" as const,
        title: `${o.name} needs ${n.open} ${itemWords(n.kind, n.size, n.open)}`,
        detail: [`By ${clockWords(n.neededBy)}`, km === undefined ? "" : `${km.toFixed(1)} km away`].filter(Boolean).join(" · "),
        href: s.role === "volunteer" ? "/board" : `/places/${o.id}`,
      },
    }));
  });
  needs.sort((a, b) => (a.km ?? 0) - (b.km ?? 0) || a.neededBy.localeCompare(b.neededBy));
  const pickups: Notice[] = s.role !== "volunteer" ? [] : offers
    .filter((o) => o.status === "ACCEPTED" && o.pickup && !o.pickup.driverId && !o.pickup.driverName)
    .map((o) => ({ id: `pickup:${o.id}`, group: "Needed near you", title: `A donor in ${o.pickup!.area} needs a driver`, detail: countsWords(o.items), href: "/board" }));
  return [...pickups, ...needs.map((n) => n.notice)].slice(0, MAX_NEARBY);
}

export const notices = (s: Session, data: Data, where: LatLon | null): Notice[] => [
  ...messageNotices(s, data),
  ...updateNotices(s, data).sort((a, b) => (b.at ?? "").localeCompare(a.at ?? "")),
  ...nearbyNotices(s, data, where),
];
