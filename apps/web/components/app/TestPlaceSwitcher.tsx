"use client";
import { Select } from "@/components/ui/Controls";
import { isMockMode } from "@/lib/api";
import { useDemo } from "@/lib/demo/store";

/**
 * Local testing only: one shelter or drop point login can act for any verified place.
 * It works because the local API takes a place id in its Demo header. With Cognito
 * the API reads the place from the saved membership, so this is never shown there.
 */
export default function TestPlaceSwitcher() {
  const session = useDemo((s) => s.session);
  const orgs = useDemo((s) => s.orgs);
  const signIn = useDemo((s) => s.signIn);
  if (process.env.NEXT_PUBLIC_AUTH_MODE !== "demo" || isMockMode() || session?.role !== "org" || !session.auth) return null;

  const places = orgs.filter((o) => o.status === "VERIFIED").sort((a, b) => a.name.localeCompare(b.name));
  const kindOf = (o: (typeof places)[number]) => [o.housesPeople && "shelter", o.takesDonations && "drop point"].filter(Boolean).join(" and ");
  const choose = (orgId: string) => {
    const account = session.auth!.split(":").slice(0, 2).join(":");
    if (orgId) signIn({ ...session, orgId, auth: `${account}:${orgId}` });
  };

  return (
    <div className="mb-8 max-w-md">
      <p className="mb-2 text-sm text-ink-muted">Local testing: act as any place</p>
      <Select aria-label="Act as place" value={session.orgId ?? ""} onChange={(e) => choose(e.target.value)}>
        <option value="">Choose a place</option>
        {places.map((o) => <option key={o.id} value={o.id}>{`${o.name} (${kindOf(o)})`}</option>)}
      </Select>
    </div>
  );
}
