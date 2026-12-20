"use client";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  RuleError,
  assertCanOffer,
  demoOrgs,
  demoToAtlas,
  nextOfferStatus,
  nextOrgStatus,
  type AtlasOrg,
  type ClaimStatus,
  type ItemCounts,
  type ItemKind,
  type ItemSize,
  type OfferAction,
  type OfferStatus,
  type Viewer,
} from "@repo/domain";
import { isMockMode, setAuthHeader } from "@/lib/api";
import { liveStore } from "@/lib/live";

/**
 * One store for every screen. In live mode it is lib/live.ts, where each action
 * is one API call. In mock mode it is the demo backend below, which runs the
 * same @repo/domain rules the Lambda runs, so the demo refuses what the API refuses.
 */

export type Role = Viewer["role"];

export interface Session {
  id: string;
  name: string;
  role: Role;
  /** Organisation this account acts for (role "org"). */
  orgId?: string;
  phone?: string;
  /** Live mode only: the Authorization header for this account. */
  auth?: string;
}

export interface DemoOrg extends AtlasOrg {
  contactName?: string;
  phone?: string;
  note?: string;
  darpanId?: string;
  reviewNote?: string;
}

export interface Offer {
  id: string;
  donorId: string;
  donorName: string;
  /** Absent until this viewer may see it. */
  donorPhone?: string;
  orgId: string;
  orgPhone?: string;
  items: ItemCounts;
  dropOffBy: string;
  note?: string;
  status: OfferStatus;
  history: { at: string; status: OfferStatus }[];
  /** Set when the donor can't bring the items and asks for a driver. */
  pickup?: { area: string; at?: { lat: number; lon: number }; driverId?: string; driverName?: string; collectedAt?: string };
  declineReason?: string;
}

export interface Run {
  id: string;
  needId: string;
  pointId: string;
  shelterId: string;
  volunteerId: string;
  volunteerName: string;
  kind: ItemKind;
  size: ItemSize;
  qty: number;
  status: ClaimStatus;
  leaseExpiresAt: string;
  createdAt: string;
  deliveryCode: string;
  history: { at: string; status: ClaimStatus }[];
}

/**
 * Threads: `review:<orgId>` (place and team), `offer:<offerId>` (donor, place,
 * and the driver once one takes the pickup), `run:<runId>` (driver, pickup
 * place and shelter).
 */
export type Speaker = "coordinator" | "org" | "donor" | "driver";
export interface Message {
  id: string;
  thread: string;
  from: Speaker;
  author: string;
  text: string;
  at: string;
}

export interface DemoState {
  session: Session | null;
  orgs: DemoOrg[];
  offers: Offer[];
  runs: Run[];
  messages: Message[];
  /** False until the first load from the API has finished. */
  loaded: boolean;
  loadError: string;
  refresh: () => Promise<void>;
  loadThread: (thread: string) => Promise<void>;
  signIn: (s: Session) => void;
  signOut: () => void;
  reset: () => void;
  createOffer: (input: { orgId: string; items: ItemCounts; dropOffBy: string; note?: string; phone: string; pickupArea?: string; pickupPin?: { lat: number; lon: number } }) => Promise<Offer>;
  moveOffer: (offerId: string, action: OfferAction, reason?: string) => Promise<void>;
  closeNeed: (orgId: string, needId: string) => Promise<void>;
  signupOrg: (input: Omit<DemoOrg, "status" | "source" | "stock" | "needs" | "submittedAt">) => Promise<DemoOrg>;
  claimListing: (orgId: string, details: { contactName: string; phone: string; note?: string; darpanId?: string; lat: number; lon: number }) => Promise<void>;
  setPhoto: (orgId: string, file: File) => Promise<void>;
  reviewOrg: (orgId: string, action: "approve" | "reject", note?: string) => Promise<void>;
  resubmitOrg: (orgId: string) => Promise<void>;
  sendMessage: (thread: string, text: string) => Promise<void>;
  takePickup: (offerId: string) => Promise<void>;
  markCollected: (offerId: string) => Promise<void>;
  postNeed: (input: { orgId: string; kind: ItemKind; size: ItemSize; total: number; neededBy: string }) => Promise<void>;
  adjustStock: (input: { orgId: string; kind: ItemKind; size: ItemSize; delta: number }) => Promise<void>;
  claimRun: (input: { needId: string; pointId: string; qty: number }) => Promise<Run>;
  pickup: (runId: string) => Promise<void>;
  deliver: (runId: string, code: string) => Promise<void>;
  releaseRun: (runId: string) => Promise<void>;
  /** Keep a run after the shelter changed its need. */
  acknowledgeRun: (runId: string) => Promise<void>;
}

const LEASE_MINUTES = 45;
const now = () => new Date().toISOString();
const uid = (p: string) => `${p}-${crypto.randomUUID().slice(0, 8)}`;
const viewerOf = (s: Session | null): Viewer => {
  if (!s) throw new RuleError("UNAUTHENTICATED", "Sign in to continue.");
  return { id: s.id, role: s.role, orgId: s.orgId };
};
const fail = (code: string, message: string): never => {
  throw new RuleError(code, message);
};

function seedState() {
  const orgs: DemoOrg[] = demoOrgs.map((o) => ({
    ...demoToAtlas(o),
    ...(o.source === "signup" ? { contactName: "Night manager" } : {}),
  }));
  const messages: Message[] = [
    { id: "m1", thread: "review:okhla", from: "org", author: "Okhla Phase 2 Shelter", text: "We run 40 beds from 8 pm. Our DUSIB letter is attached.", at: new Date(Date.now() - 4 * 36e5).toISOString() },
    { id: "m2", thread: "review:okhla", from: "coordinator", author: "Blanket Run", text: "Thanks. Can you share a phone number we can call back on, and the gate timings?", at: new Date(Date.now() - 3 * 36e5).toISOString() },
  ];
  // One donor who asked for a driver, already accepted by Seva, so the driver flow shows on first load.
  const acceptedAt = new Date(Date.now() - 20 * 6e4).toISOString();
  const offers: Offer[] = [
    {
      id: "offer-meera",
      donorId: "donor-meera",
      donorName: "Meera Shah",
      donorPhone: "+91 98100 22334",
      orgId: "seva",
      items: { "blanket:adult": 6, "jacket:kids": 2 },
      dropOffBy: new Date(Date.now() + 3 * 36e5).toISOString(),
      status: "ACCEPTED",
      history: [{ at: new Date(Date.now() - 40 * 6e4).toISOString(), status: "OFFERED" }, { at: acceptedAt, status: "ACCEPTED" }],
      pickup: { area: "Lajpat Nagar 2, near the metro gate" },
    },
  ];
  messages.push(
    { id: "m3", thread: "offer:offer-meera", from: "org", author: "Seva Night Shelter", text: "Thank you, Meera. We'll find a driver for you tonight.", at: acceptedAt },
    { id: "m4", thread: "offer:offer-meera", from: "donor", author: "Meera Shah", text: "Great. The bags are ready at the gate after 7.", at: new Date(Date.now() - 15 * 6e4).toISOString() },
  );
  return { orgs, offers, runs: [] as Run[], messages };
}

/** Who may read and write a thread. Mirrors canReadThread in @repo/domain, extended to offers and deliveries. */
export function canPost(state: { offers: Offer[]; runs: Run[] }, thread: string, v: Viewer): boolean {
  const [kind, id] = thread.split(":") as [string, string];
  if (v.role === "coordinator") return true;
  if (kind === "review") return v.role === "org" && v.orgId === id;
  if (kind === "offer") {
    const o = state.offers.find((x) => x.id === id);
    return !!o && ((v.role === "donor" && v.id === o.donorId) || (v.role === "org" && v.orgId === o.orgId) || (v.role === "volunteer" && v.id === o.pickup?.driverId));
  }
  if (kind === "run") {
    const r = state.runs.find((x) => x.id === id);
    return !!r && ((v.role === "volunteer" && v.id === r.volunteerId) || (v.role === "org" && (v.orgId === r.pointId || v.orgId === r.shelterId)));
  }
  return false;
}

const countsKey = (kind: ItemKind, size: ItemSize) => `${kind}:${size}` as const;

type Update = (part: Partial<DemoState>) => void;

function mockStore(set: Update, get: () => DemoState): DemoState {
  const updateOrg = (id: string, fn: (o: DemoOrg) => DemoOrg) =>
    set({ orgs: get().orgs.map((o) => (o.id === id ? fn(o) : o)) });
  const orgOr404 = (id: string) => get().orgs.find((o) => o.id === id) ?? fail("NOT_FOUND", "This place is not on Blanket Run.");
  const addStock = (o: DemoOrg, kind: ItemKind, size: ItemSize, delta: number): DemoOrg => {
    const line = o.stock.find((s) => s.kind === kind && s.size === size);
    const next = Math.max(0, (line?.qty ?? 0) + delta);
    const stock = line
      ? o.stock.map((s) => (s === line ? { ...s, qty: next } : s))
      : [...o.stock, { kind, size, qty: next, reserved: 0 }];
    return { ...o, stock };
  };

  return {
    session: null,
    ...seedState(),
    loaded: true,
    loadError: "",
    refresh: async () => undefined,
    loadThread: async () => undefined,
    signIn: (session) => set({ session }),
    signOut: () => set({ session: null }),
    reset: () => set({ ...seedState() }),

    createOffer: async ({ orgId, items, dropOffBy, note, phone, pickupArea, pickupPin }) => {
      const session = get().session;
      const org = orgOr404(orgId);
      assertCanOffer(org, viewerOf(session));
      const total = Object.values(items).reduce((t, n) => t + (n ?? 0), 0);
      if (total < 1) fail("INVALID", "Add at least one item.");
      const offer: Offer = {
        id: uid("offer"),
        donorId: session!.id,
        donorName: session!.name,
        donorPhone: phone,
        orgId,
        items,
        dropOffBy,
        note,
        status: "OFFERED",
        history: [{ at: now(), status: "OFFERED" }],
        ...(pickupArea ? { pickup: { area: pickupArea, ...(pickupPin ? { at: pickupPin } : {}) } } : {}),
      };
      set({ offers: [offer, ...get().offers] });
      return offer;
    },

    moveOffer: async (offerId, action, reason) => {
      const offer = get().offers.find((o) => o.id === offerId) ?? fail("NOT_FOUND", "Offer not found.");
      const to = nextOfferStatus(offer, action, viewerOf(get().session));
      set({ offers: get().offers.map((o) => (o.id === offerId ? { ...o, status: to, history: [...o.history, { at: now(), status: to }], ...(reason ? { declineReason: reason } : {}) } : o)) });
      // Received items join a drop point's stock, so they can go out on runs. A shelter uses them, so its needs shrink.
      if (to === "RECEIVED")
        for (const [key, qty] of Object.entries(offer.items)) {
          const [kind, size] = key.split(":") as [ItemKind, ItemSize];
          if (!qty) continue;
          updateOrg(offer.orgId, (o) =>
            o.takesDonations
              ? addStock(o, kind, size, qty)
              : { ...o, needs: o.needs.map((n) => (n.kind === kind && n.size === size ? { ...n, open: Math.max(0, n.open - qty) } : n)) },
          );
        }
    },

    signupOrg: async (input) => {
      const session = get().session;
      if (session?.role !== "org") fail("FORBIDDEN", "Sign in with an organisation account to register.");
      if (get().orgs.some((o) => o.id === input.id)) fail("EXISTS", "An organisation with that name is already on Blanket Run.");
      const org: DemoOrg = { ...input, status: "PENDING", source: "signup", stock: [], needs: [], submittedAt: now() };
      set({ orgs: [...get().orgs, org], session: { ...session!, orgId: org.id } });
      return org;
    },

    claimListing: async (orgId, details) => {
      const session = get().session;
      const org = orgOr404(orgId);
      const status = nextOrgStatus(org, "claim", viewerOf(session));
      updateOrg(orgId, (o) => ({ ...o, ...details, status, submittedAt: now() }));
      set({ session: { ...session!, orgId } });
    },

    setPhoto: async (orgId, file) => updateOrg(orgId, (o) => ({ ...o, photoUrl: URL.createObjectURL(file) })),

    reviewOrg: async (orgId, action, note) => {
      const org = orgOr404(orgId);
      const status = nextOrgStatus(org, action, viewerOf(get().session));
      updateOrg(orgId, (o) => ({ ...o, status, reviewNote: action === "reject" ? note : undefined }));
      if (note) await get().sendMessage(`review:${orgId}`, note);
    },

    resubmitOrg: async (orgId) => {
      const status = nextOrgStatus(orgOr404(orgId), "resubmit", viewerOf(get().session));
      updateOrg(orgId, (o) => ({ ...o, status, reviewNote: undefined, submittedAt: now() }));
    },

    sendMessage: async (thread, text) => {
      const session = get().session;
      const v = viewerOf(session);
      if (!canPost(get(), thread, v)) fail("FORBIDDEN", "Only the people in this conversation can write here.");
      const speaker: Speaker = v.role === "coordinator" ? "coordinator" : v.role === "volunteer" ? "driver" : v.role;
      const author = speaker === "coordinator" ? "Blanket Run team" : speaker === "org" ? orgOr404(v.orgId ?? "").name : session!.name;
      const msg: Message = { id: uid("msg"), thread, from: speaker, author, text: text.trim(), at: now() };
      if (!msg.text) fail("INVALID", "Write a message first.");
      set({ messages: [...get().messages, msg] });
    },

    takePickup: async (offerId) => {
      const session = get().session;
      if (viewerOf(session).role !== "volunteer") fail("FORBIDDEN", "Sign in as a driver to take a pickup.");
      const offer = get().offers.find((o) => o.id === offerId) ?? fail("NOT_FOUND", "That pickup is gone.");
      if (offer.status !== "ACCEPTED" || !offer.pickup) fail("BAD_STATE", "This offer isn't waiting for a driver.");
      if (offer.pickup!.driverId) fail("ALREADY_CLAIMED", "Another driver just took this pickup.");
      set({ offers: get().offers.map((o) => (o.id === offerId ? { ...o, pickup: { ...o.pickup!, driverId: session!.id, driverName: session!.name } } : o)) });
    },

    markCollected: async (offerId) => {
      const session = get().session;
      const offer = get().offers.find((o) => o.id === offerId) ?? fail("NOT_FOUND", "That pickup is gone.");
      if (offer.pickup?.driverId !== session?.id) fail("FORBIDDEN", "Only the driver on this pickup can do this.");
      set({ offers: get().offers.map((o) => (o.id === offerId ? { ...o, pickup: { ...o.pickup!, collectedAt: now() } } : o)) });
    },

    postNeed: async ({ orgId, kind, size, total, neededBy }) => {
      const v = viewerOf(get().session);
      const org = orgOr404(orgId);
      if (v.role !== "coordinator" && v.orgId !== orgId) fail("FORBIDDEN", "You can only post needs for your own shelter.");
      if (org.status !== "VERIFIED" || !org.housesPeople) fail("FORBIDDEN", "Only verified shelters can post needs.");
      if (total < 1 || total > 500) fail("INVALID", "Ask for between 1 and 500 items.");
      // One open need per item: asking again adds to it and keeps the sooner deadline.
      const same = org.needs.find((n) => n.open > 0 && n.kind === kind && n.size === size);
      updateOrg(orgId, (o) => ({
        ...o,
        needs: same
          ? o.needs.map((n) => (n.id === same.id ? { ...n, total: n.total + total, open: n.open + total, neededBy: Date.parse(neededBy) < Date.parse(n.neededBy) ? neededBy : n.neededBy } : n))
          : [...o.needs, { id: uid("need"), kind, size, total, open: total, neededBy }],
      }));
    },

    closeNeed: async (orgId, needId) => {
      const v = viewerOf(get().session);
      if (v.role !== "coordinator" && v.orgId !== orgId) fail("FORBIDDEN", "You can only close needs for your own shelter.");
      // Runs already on the way still arrive; only the unclaimed part closes.
      updateOrg(orgId, (o) => ({ ...o, needs: o.needs.map((n) => (n.id === needId ? { ...n, total: n.total - n.open, open: 0 } : n)) }));
    },

    adjustStock: async ({ orgId, kind, size, delta }) => {
      const v = viewerOf(get().session);
      if (v.role !== "coordinator" && v.orgId !== orgId) fail("FORBIDDEN", "You can only change stock at your own place.");
      const line = orgOr404(orgId).stock.find((s) => s.kind === kind && s.size === size);
      if ((line?.qty ?? 0) + delta < 0) fail("STOCK_TOO_LOW", `Only ${line?.qty ?? 0} on hand.`);
      updateOrg(orgId, (o) => addStock(o, kind, size, delta));
    },

    // Mirrors the atomic claim: need.open and stock must both cover qty, or nothing changes.
    claimRun: async ({ needId, pointId, qty }) => {
      const session = get().session;
      const v = viewerOf(session);
      if (v.role !== "volunteer") fail("FORBIDDEN", "Sign in as a volunteer to carry a run.");
      const shelter = get().orgs.find((o) => o.needs.some((n) => n.id === needId)) ?? fail("NOT_FOUND", "That need is gone.");
      const need = shelter.needs.find((n) => n.id === needId)!;
      const point = orgOr404(pointId);
      const line = point.stock.find((s) => s.kind === need.kind && s.size === need.size);
      if (need.open < qty) fail("NEED_CHANGED", need.open ? `Someone just took some. Only ${need.open} still needed.` : "This need was just filled by someone else.");
      if (!line || line.qty < qty) fail("STOCK_TOO_LOW", `${point.name} has only ${line?.qty ?? 0} left.`);
      const run: Run = {
        id: uid("run"),
        needId,
        pointId,
        shelterId: shelter.id,
        volunteerId: session!.id,
        volunteerName: session!.name,
        kind: need.kind,
        size: need.size,
        qty,
        status: "CLAIMED",
        leaseExpiresAt: new Date(Date.now() + LEASE_MINUTES * 6e4).toISOString(),
        createdAt: now(),
        deliveryCode: String(1000 + Math.floor(Math.random() * 9000)),
        history: [{ at: now(), status: "CLAIMED" }],
      };
      updateOrg(pointId, (o) => ({ ...o, stock: o.stock.map((s) => (s === line ? { ...s, qty: s.qty - qty, reserved: s.reserved + qty } : s)) }));
      updateOrg(shelter.id, (o) => ({ ...o, needs: o.needs.map((n) => (n.id === needId ? { ...n, open: n.open - qty } : n)) }));
      set({ runs: [run, ...get().runs] });
      return run;
    },

    // The demo has no shelter editing a need under a run, so nothing ever needs keeping.
    acknowledgeRun: async () => fail("BAD_STATE", "Nothing to review on this delivery."),

    pickup: async (runId) => {
      const run = get().runs.find((r) => r.id === runId) ?? fail("NOT_FOUND", "Run not found.");
      if (run.status !== "CLAIMED") fail("BAD_STATE", "This run is not waiting for pickup.");
      set({ runs: get().runs.map((r) => (r.id === runId ? { ...r, status: "PICKED_UP", history: [...r.history, { at: now(), status: "PICKED_UP" }] } : r)) });
    },

    deliver: async (runId, code) => {
      const run = get().runs.find((r) => r.id === runId) ?? fail("NOT_FOUND", "Run not found.");
      if (run.status !== "PICKED_UP") fail("BAD_STATE", "Pick the bundle up before delivering it.");
      if (code !== run.deliveryCode) fail("WRONG_CODE", "That code doesn't match. Ask the shelter to read it again.");
      updateOrg(run.pointId, (o) => ({ ...o, stock: o.stock.map((s) => (s.kind === run.kind && s.size === run.size ? { ...s, reserved: Math.max(0, s.reserved - run.qty) } : s)) }));
      set({ runs: get().runs.map((r) => (r.id === runId ? { ...r, status: "DELIVERED", history: [...r.history, { at: now(), status: "DELIVERED" }] } : r)) });
    },

    releaseRun: async (runId) => {
      const run = get().runs.find((r) => r.id === runId) ?? fail("NOT_FOUND", "Run not found.");
      if (run.status !== "CLAIMED") fail("BAD_STATE", "Only a run not yet picked up can be released.");
      updateOrg(run.pointId, (o) => ({ ...o, stock: o.stock.map((s) => (s.kind === run.kind && s.size === run.size ? { ...s, qty: s.qty + run.qty, reserved: Math.max(0, s.reserved - run.qty) } : s)) }));
      updateOrg(run.shelterId, (o) => ({ ...o, needs: o.needs.map((n) => (n.id === run.needId ? { ...n, open: n.open + run.qty } : n)) }));
      set({ runs: get().runs.map((r) => (r.id === runId ? { ...r, status: "RELEASED", history: [...r.history, { at: now(), status: "RELEASED" }] } : r)) });
    },
  };
}

export const useDemo = create<DemoState>()(
  persist(
    (set, get) => (isMockMode() ? mockStore(set, get) : liveStore(set, get)),
    {
      // Separate keys, so switching modes never shows demo data as live.
      name: isMockMode() ? "blanket-run-demo" : "blanket-run-live",
      version: 4,
      // Older demo state (v1 review messages by orgId, v2 without the seeded pickup, v3 with more places) is simply reseeded.
      migrate: () => (isMockMode() ? { session: null, ...seedState() } : { session: null }),
      storage: createJSONStorage(() => localStorage),
      // Rehydrated after mount (DemoProvider) so the first client render matches the server.
      skipHydration: true,
      // Live data always comes from the API; only the login is kept.
      partialize: ({ session, orgs, offers, runs, messages }) => (isMockMode() ? { session, orgs, offers, runs, messages } : { session }),
    },
  ),
);

useDemo.subscribe((s) => setAuthHeader(s.session?.auth ?? null));

export const itemKey = countsKey;
export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "That didn't work. Try again.");
