"use client";
import { useRouter } from "next/navigation";
import AppShell from "@/components/app/AppShell";
import { useDemo, type Role, type Session } from "@/lib/demo/store";

const SAMPLE_ORG = "seva";

const roles: { role: Role; title: string; body: string; home: string; session: Omit<Session, "role"> }[] = [
  { role: "donor", title: "I want to give", body: "Offer blankets or jackets to a shelter or drop point near you.", home: "/", session: { id: "donor-asha", name: "Asha Verma" } },
  { role: "volunteer", title: "I can deliver", body: "Pick up items from a drop point and take them to a shelter tonight.", home: "/board", session: { id: "volunteer-ravi", name: "Ravi Kumar" } },
  { role: "org", title: "I run a shelter or drop point", body: "Say yes to donors, post what you need, and confirm deliveries.", home: "/org", session: { id: "org-seva", name: "Seva Night Shelter", orgId: SAMPLE_ORG } },
  { role: "coordinator", title: "I'm on the Blanket Run team", body: "Check new places before donors can send them items.", home: "/admin", session: { id: "coordinator-1", name: "Blanket Run team" } },
];

export default function SignIn({ next }: { next: string | null }) {
  const router = useRouter();
  const signIn = useDemo((s) => s.signIn);
  const go = (session: Session, home: string) => {
    signIn(session);
    router.push(next ?? home);
  };

  return (
    <AppShell title="How do you want to help?" lead="Pick one to continue. You can switch any time.">
      <ul className="grid gap-3 sm:grid-cols-2">
        {roles.map((r) => (
          <li key={r.role}>
            <button
              type="button"
              onClick={() => go({ ...r.session, role: r.role }, r.home)}
              className="group h-full w-full rounded-2xl border border-line p-5 text-left transition-colors duration-150 hover:border-ice hover:bg-ice-tint active:scale-[0.99]"
            >
              <span className="block text-lg font-bold text-ink group-hover:text-ice">{r.title}</span>
              <span className="mt-1 block text-ink-muted">{r.body}</span>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-ice">
                Continue <span aria-hidden="true">→</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-ink-muted">
        Run a place that isn&apos;t on the map?{" "}
        <button type="button" onClick={() => go({ id: `org-${crypto.randomUUID().slice(0, 6)}`, name: "New organisation", role: "org" }, "/orgs/new")} className="min-h-11 font-semibold text-ice underline decoration-ice-soft underline-offset-4 hover:decoration-ice">
          Add it here
        </button>
      </p>
    </AppShell>
  );
}
