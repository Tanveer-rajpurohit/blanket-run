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

/**
 * The demo backend. Every action here is one API endpoint (see
 * docs/09-ui-and-api-contract.md) and runs the same @repo/domain rules the
 * Lambda runs, so the demo refuses exactly what the real API refuses.
 * Swap an action for an apiPost() call and the screen keeps working.
 */

export type Role = Viewer["role"];

export interface Session {
  id: string;
  name: string;
  role: Role;
  /** Organisation this account acts for (role "org"). */
  orgId?: string;
  phone?: string;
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
  donorPhone: string;
  orgId: string;
  items: ItemCounts;
  dropOffBy: string;
  note?: string;
  status: OfferStatus;
  history: { at: string; status: OfferStatus }[];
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

export interface Message {
  id: string;
  orgId: string;
  from: "coordinator" | "org";
  author: string;
  text: string;
  at: string;
}

interface DemoState {
  session: Session | null;
  orgs: DemoOrg[];
  offers: Offer[];
  runs: Run[];
  messages: Message[];
  signIn: (s: Session) => void;
  signOut: () => void;
  reset: () => void;
  createOffer: (input: { orgId: string; items: ItemCounts; dropOffBy: string; note?: string; phone: string }) => Offer;
  moveOffer: (offerId: string, action: OfferAction) => void;
  signupOrg: (input: Omit<DemoOrg, "status" | "source" | "stock" | "needs" | "submittedAt">) => DemoOrg;
  claimListing: (orgId: string, contact: { contactName: string; phone: string; note?: string; darpanId?: string }) => void;
  reviewOrg: (orgId: string, action: "approve" | "reject", note?: string) => void;
  resubmitOrg: (orgId: string) => void;
  sendMessage: (orgId: string, text: string) => void;
  postNeed: (input: { orgId: string; kind: ItemKind; size: ItemSize; total: number; neededBy: string }) => void;
  adjustStock: (input: { orgId: string; kind: ItemKind; size: ItemSize; delta: number }) => void;
  claimRun: (input: { needId: string; pointId: string; qty: number }) => Run;
  pickup: (runId: string) => void;
  deliver: (runId: string, code: string) => void;
  releaseRun: (runId: string) => void;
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
    ...(o.source === "signup" ? { contactName: "Demo contact", phone: "+91 90000 00000" } : {}),
  }));
  const messages: Message[] = [
    { id: "m1", orgId: "okhla", from: "org", author: "Okhla Phase 2 Shelter", text: "We run 40 beds from 8 pm. Our DUSIB letter is attached.", at: new Date(Date.now() - 4 * 36e5).toISOString() },
    { id: "m2", orgId: "okhla", from: "coordinator", author: "Blanket Run", text: "Thanks. Can you share a phone number we can call back on, and the gate timings?", at: new Date(Date.now() - 3 * 36e5).toISOString() },
  ];
  return { orgs, offers: [] as Offer[], runs: [] as Run[], messages };
}

const countsKey = (kind: ItemKind, size: ItemSize) => `${kind}:${size}` as const;

export const useDemo = create<DemoState>()(
  persist(
    (set, get) => {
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
        signIn: (session) => set({ session }),
        signOut: () => set({ session: null }),
        reset: () => set({ ...seedState() }),

        createOffer: ({ orgId, items, dropOffBy, note, phone }) => {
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
          };
          set({ offers: [offer, ...get().offers] });
          return offer;
        },

        moveOffer: (offerId, action) => {
          const offer = get().offers.find((o) => o.id === offerId) ?? fail("NOT_FOUND", "Offer not found.");
          const to = nextOfferStatus(offer, action, viewerOf(get().session));
          set({ offers: get().offers.map((o) => (o.id === offerId ? { ...o, status: to, history: [...o.history, { at: now(), status: to }] } : o)) });
          // Received items join the place's stock, so they can go out on runs.
          if (to === "RECEIVED")
            for (const [key, qty] of Object.entries(offer.items)) {
              const [kind, size] = key.split(":") as [ItemKind, ItemSize];
              if (qty) updateOrg(offer.orgId, (o) => addStock(o, kind, size, qty));
            }
        },

        signupOrg: (input) => {
          const session = get().session;
          if (session?.role !== "org") fail("FORBIDDEN", "Sign in with an organisation account to register.");
          if (get().orgs.some((o) => o.id === input.id)) fail("EXISTS", "An organisation with that name is already on Blanket Run.");
          const org: DemoOrg = { ...input, status: "PENDING", source: "signup", stock: [], needs: [], submittedAt: now() };
          set({ orgs: [...get().orgs, org], session: { ...session!, orgId: org.id } });
          return org;
        },

        claimListing: (orgId, contact) => {
          const session = get().session;
          const org = orgOr404(orgId);
          const status = nextOrgStatus(org, "claim", viewerOf(session));
          updateOrg(orgId, (o) => ({ ...o, ...contact, status, submittedAt: now() }));
          set({ session: { ...session!, orgId } });
        },

        reviewOrg: (orgId, action, note) => {
          const org = orgOr404(orgId);
          const status = nextOrgStatus(org, action, viewerOf(get().session));
          updateOrg(orgId, (o) => ({ ...o, status, reviewNote: action === "reject" ? note : undefined }));
          if (note) get().sendMessage(orgId, note);
        },

        resubmitOrg: (orgId) => {
          const status = nextOrgStatus(orgOr404(orgId), "resubmit", viewerOf(get().session));
          updateOrg(orgId, (o) => ({ ...o, status, reviewNote: undefined, submittedAt: now() }));
        },

        sendMessage: (orgId, text) => {
          const session = get().session;
          const v = viewerOf(session);
          if (v.role !== "coordinator" && v.orgId !== orgId) fail("FORBIDDEN", "Only this organisation and coordinators can see this thread.");
          const msg: Message = {
            id: uid("msg"),
            orgId,
            from: v.role === "coordinator" ? "coordinator" : "org",
            author: v.role === "coordinator" ? "Blanket Run" : orgOr404(orgId).name,
            text: text.trim(),
            at: now(),
          };
          if (!msg.text) fail("INVALID", "Write a message first.");
          set({ messages: [...get().messages, msg] });
        },

        postNeed: ({ orgId, kind, size, total, neededBy }) => {
          const v = viewerOf(get().session);
          const org = orgOr404(orgId);
          if (v.role !== "coordinator" && v.orgId !== orgId) fail("FORBIDDEN", "You can only post needs for your own shelter.");
          if (org.status !== "VERIFIED" || !org.housesPeople) fail("FORBIDDEN", "Only verified shelters can post needs.");
          if (total < 1 || total > 500) fail("INVALID", "Ask for between 1 and 500 items.");
          updateOrg(orgId, (o) => ({ ...o, needs: [...o.needs, { id: uid("need"), kind, size, total, open: total, neededBy }] }));
        },

        adjustStock: ({ orgId, kind, size, delta }) => {
          const v = viewerOf(get().session);
          if (v.role !== "coordinator" && v.orgId !== orgId) fail("FORBIDDEN", "You can only change stock at your own place.");
          const line = orgOr404(orgId).stock.find((s) => s.kind === kind && s.size === size);
          if ((line?.qty ?? 0) + delta < 0) fail("STOCK_TOO_LOW", `Only ${line?.qty ?? 0} on hand.`);
          updateOrg(orgId, (o) => addStock(o, kind, size, delta));
        },

        // Mirrors the atomic claim: need.open and stock must both cover qty, or nothing changes.
        claimRun: ({ needId, pointId, qty }) => {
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

        pickup: (runId) => {
          const run = get().runs.find((r) => r.id === runId) ?? fail("NOT_FOUND", "Run not found.");
          if (run.status !== "CLAIMED") fail("BAD_STATE", "This run is not waiting for pickup.");
          set({ runs: get().runs.map((r) => (r.id === runId ? { ...r, status: "PICKED_UP", history: [...r.history, { at: now(), status: "PICKED_UP" }] } : r)) });
        },

        deliver: (runId, code) => {
          const run = get().runs.find((r) => r.id === runId) ?? fail("NOT_FOUND", "Run not found.");
          if (run.status !== "PICKED_UP") fail("BAD_STATE", "Pick the bundle up before delivering it.");
          if (code !== run.deliveryCode) fail("WRONG_CODE", "That code doesn't match. Ask the shelter to read it again.");
          updateOrg(run.pointId, (o) => ({ ...o, stock: o.stock.map((s) => (s.kind === run.kind && s.size === run.size ? { ...s, reserved: Math.max(0, s.reserved - run.qty) } : s)) }));
          set({ runs: get().runs.map((r) => (r.id === runId ? { ...r, status: "DELIVERED", history: [...r.history, { at: now(), status: "DELIVERED" }] } : r)) });
        },

        releaseRun: (runId) => {
          const run = get().runs.find((r) => r.id === runId) ?? fail("NOT_FOUND", "Run not found.");
          if (run.status !== "CLAIMED") fail("BAD_STATE", "Only a run not yet picked up can be released.");
          updateOrg(run.pointId, (o) => ({ ...o, stock: o.stock.map((s) => (s.kind === run.kind && s.size === run.size ? { ...s, qty: s.qty + run.qty, reserved: Math.max(0, s.reserved - run.qty) } : s)) }));
          updateOrg(run.shelterId, (o) => ({ ...o, needs: o.needs.map((n) => (n.id === run.needId ? { ...n, open: n.open + run.qty } : n)) }));
          set({ runs: get().runs.map((r) => (r.id === runId ? { ...r, status: "RELEASED", history: [...r.history, { at: now(), status: "RELEASED" }] } : r)) });
        },
      };
    },
    {
      name: "blanket-run-demo",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      // Rehydrated after mount (DemoProvider) so the first client render matches the server.
      skipHydration: true,
      partialize: ({ session, orgs, offers, runs, messages }) => ({ session, orgs, offers, runs, messages }),
    },
  ),
);

export const itemKey = countsKey;
export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "That didn't work. Try again.");
