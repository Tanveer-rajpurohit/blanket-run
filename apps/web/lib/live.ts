/**
 * The live store: the same actions as the demo store, each one API call
 * followed by a reload. Nothing is kept only in the browser.
 */
import type { Atlas, Claim, ItemCounts, OfferStatus } from "@repo/domain";
import { ApiError, apiGet, apiPost } from "./api";
import type { DemoOrg, DemoState, Message, Offer, Run } from "./demo/store";

type Set = (part: Partial<DemoState>) => void;
type Get = () => DemoState;
type OrgDetails = Omit<DemoOrg, "stock" | "needs">;
interface OpenPickup {
  id: string;
  orgId: string;
  items: ItemCounts;
  dropOffBy: string;
  pickup: { area: string };
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : "That didn't work. Try again.");

/** The public list never says who is giving, so the card names them only as a donor. */
const toOffer = (p: OpenPickup): Offer => ({ ...p, donorId: "", donorName: "A donor", status: "ACCEPTED" as OfferStatus, history: [] });

const toRun = (c: Claim): Run => ({
  ...c,
  deliveryCode: c.deliveryCode ?? "",
  history: [{ at: c.createdAt, status: "CLAIMED" }, ...(c.status === "CLAIMED" ? [] : [{ at: c.updatedAt, status: c.status }])],
});

function mergeOrgs(atlas: Atlas, details: OrgDetails[]): DemoOrg[] {
  const extra = new Map(details.map((d) => [d.id, d]));
  const orgs = atlas.orgs.map((o) => ({ ...o, ...extra.get(o.id) }));
  const listed = new Set(atlas.orgs.map((o) => o.id));
  return [...orgs, ...details.filter((d) => !listed.has(d.id)).map((d) => ({ ...d, stock: [], needs: [] }))];
}

/** Everything this account's screens show. */
async function load({ session }: DemoState) {
  const role = session?.role;
  const place = role === "org" ? session?.orgId : undefined;
  const openPickups = async () => (await apiGet<{ pickups: OpenPickup[] }>("/pickups")).pickups.map(toOffer);
  const offers = async (): Promise<Offer[]> => {
    if (role === "donor") return (await apiGet<{ offers: Offer[] }>("/offers")).offers;
    if (place) return (await apiGet<{ offers: Offer[] }>(`/orgs/${place}/offers`)).offers;
    if (role !== "volunteer") return openPickups();
    const [open, mine] = await Promise.all([openPickups(), apiGet<{ pickups: Offer[] }>("/pickups/mine")]);
    const taken = new Set(mine.pickups.map((o) => o.id));
    return [...mine.pickups, ...open.filter((o) => !taken.has(o.id))];
  };
  const runs = async (): Promise<Run[]> => {
    if (role !== "volunteer" && !place) return [];
    return (await apiGet<{ claims: Claim[] }>(place ? `/claims?shelterId=${place}` : "/claims")).claims.map(toRun);
  };
  const details = async (): Promise<OrgDetails[]> => {
    if (place) return [(await apiGet<{ org: OrgDetails }>(`/orgs/${place}`)).org];
    return role === "coordinator" ? (await apiGet<{ orgs: OrgDetails[] }>("/orgs/queue")).orgs : [];
  };
  const [atlas, own, allOffers, allRuns] = await Promise.all([apiGet<Atlas>("/atlas"), details(), offers(), runs()]);
  return { orgs: mergeOrgs(atlas, own), offers: allOffers, runs: allRuns };
}

async function uploadPhoto(orgId: string, file: File) {
  const link = await apiPost<{ url: string; key: string }>(`/orgs/${orgId}/photo/upload-url`, { contentType: file.type, size: file.size });
  const put = await fetch(link.url, { method: "PUT", body: file, headers: { "content-type": file.type } }).catch(() => null);
  if (!put?.ok) throw new ApiError(put?.status ?? 0, "UPLOAD_FAILED", "The photo didn't upload. Try again.");
  await apiPost(`/orgs/${orgId}/photo`, { key: link.key });
}

export function liveStore(set: Set, get: Get): DemoState {
  const post = async <T,>(path: string, body?: unknown): Promise<T> => {
    const out = await apiPost<T>(path, body);
    await get().refresh();
    return out;
  };
  const joinPlace = (orgId: string) => set({ session: { ...get().session!, orgId } });

  return {
    session: null,
    orgs: [],
    offers: [],
    runs: [],
    messages: [],
    loaded: false,
    loadError: "",

    // A different account must never see what the last one loaded.
    signIn: (session) => set({ session, offers: [], runs: [], messages: [] }),
    signOut: () => set({ session: null, offers: [], runs: [], messages: [] }),
    reset: () => undefined,

    refresh: async () => {
      const before = get().session;
      try {
        const next = await load(get());
        const now = get().session;
        if (now?.id === before?.id && now?.orgId === before?.orgId) set({ ...next, loaded: true, loadError: "" });
      } catch (error) {
        const isExpired = error instanceof ApiError && error.status === 401 && before;
        if (isExpired) get().signOut();
        set({ loaded: true, loadError: isExpired ? "Your session ended. Sign in again." : messageOf(error) });
      }
    },
    loadThread: async (thread) => {
      const { messages } = await apiGet<{ messages: Omit<Message, "id" | "thread">[] }>(`/threads/${encodeURIComponent(thread)}/messages`);
      const fresh = messages.map((m, i) => ({ ...m, id: `${thread}-${i}`, thread }));
      set({ messages: [...get().messages.filter((m) => m.thread !== thread), ...fresh] });
    },
    sendMessage: async (thread, text) => {
      await apiPost(`/threads/${encodeURIComponent(thread)}/messages`, { text });
      await get().loadThread(thread);
    },

    createOffer: async (input) => (await post<{ offer: Offer }>("/offers", input)).offer,
    moveOffer: (id, action, reason) => post(`/offers/${id}/${action}`, reason ? { reason } : undefined),
    takePickup: (id) => post(`/offers/${id}/pickup/take`),
    markCollected: (id) => post(`/offers/${id}/pickup/collected`),

    signupOrg: async (input) => {
      const { org } = await apiPost<{ org: OrgDetails }>("/orgs", input);
      joinPlace(org.id);
      await get().refresh();
      return { ...org, stock: [], needs: [] };
    },
    claimListing: async (orgId, details) => {
      await apiPost(`/orgs/${orgId}/claim`, details);
      joinPlace(orgId);
      await get().refresh();
    },
    setPhoto: async (orgId, file) => {
      await uploadPhoto(orgId, file);
      await get().refresh();
    },
    reviewOrg: async (orgId, action, note) => {
      // Sending back posts the note itself; an approval note is an ordinary message.
      if (action === "approve" && note) await apiPost(`/threads/${encodeURIComponent(`review:${orgId}`)}/messages`, { text: note });
      await post(`/orgs/${orgId}/${action}`, action === "reject" ? { note } : undefined);
    },
    resubmitOrg: (orgId) => post(`/orgs/${orgId}/resubmit`),

    postNeed: ({ orgId, ...need }) => post("/needs", { shelterId: orgId, ...need }),
    closeNeed: (_orgId, needId) => post(`/needs/${needId}/close`),
    adjustStock: ({ orgId, ...change }) => post("/stock", { pointId: orgId, ...change }),

    claimRun: async (input) => toRun((await post<{ claim: Claim }>("/claims", { ...input, idempotencyKey: crypto.randomUUID() })).claim),
    pickup: (id) => post(`/claims/${id}/pickup`),
    deliver: (id, code) => post(`/claims/${id}/deliver`, { code }),
    releaseRun: (id) => post(`/claims/${id}/release`),
    acknowledgeRun: (id) => post(`/claims/${id}/ack`),
  };
}
