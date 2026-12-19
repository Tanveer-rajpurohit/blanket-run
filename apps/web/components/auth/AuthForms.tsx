"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { RoleArt, type RoleArtKind } from "@/components/art/Art";
import { useDemo, type Role, type Session } from "@/lib/demo/store";

const ROLES: { art: RoleArtKind; role: Role; title: string; body: string; home: string }[] = [
  { art: "donor", role: "donor", title: "Donor", body: "Give blankets and jackets", home: "/" },
  { art: "driver", role: "volunteer", title: "Driver", body: "Carry items to shelters", home: "/board" },
  { art: "org", role: "org", title: "Shelter or drop point", body: "Ask for what you need", home: "/org" },
  { art: "team", role: "coordinator", title: "Blanket Run team", body: "Verify new places", home: "/admin" },
];
const SAMPLE_ORG = { id: "seva", name: "Seva Night Shelter" };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function RolePicker({ value, onChange }: { value: Role; onChange: (r: Role) => void }) {
  return (
    <fieldset>
      <legend className="sr-only">I am a</legend>
      <div className="grid grid-cols-2 gap-3">
        {ROLES.map((r) => {
          const on = value === r.role;
          return (
            <label key={r.role} className={`group cursor-pointer overflow-hidden rounded-xl border transition-colors duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ice ${on ? "border-ice ring-2 ring-ice" : "border-line hover:border-ice-soft"}`}>
              <input type="radio" name="role" value={r.role} checked={on} onChange={() => onChange(r.role)} className="sr-only" />
              <RoleArt role={r.art} className="aspect-[2/1]" />
              <span className="block px-3 pt-2 pb-2.5">
                <span className={`block text-sm font-medium ${on ? "text-ice" : "text-ink"}`}>{r.title}</span>
                <span className="block text-xs text-ink-muted">{r.body}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function Field({ label, error, hint, type = "text", ...input }: { label: string; error?: string; hint?: string } & React.ComponentProps<"input">) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const isPassword = type === "password";
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium text-ink">{label}</label>
      <div className="relative">
        <input {...input} id={id} type={isPassword && shown ? "text" : type} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-e` : hint ? `${id}-h` : undefined}
          className={`min-h-12 w-full rounded-xl border bg-white px-4 text-base text-ink outline-none placeholder:text-ink-faint focus:border-ice focus:ring-4 focus:ring-ice-tint ${isPassword ? "pr-14" : ""} ${error ? "border-rust" : "border-ink-faint"}`} />
        {isPassword && (
          <button type="button" onClick={() => setShown((v) => !v)} aria-label={shown ? "Hide" : "Show"} aria-controls={id}
            className="absolute top-1/2 right-1 grid h-10 min-w-11 -translate-y-1/2 place-items-center rounded-lg px-2 text-sm font-medium text-ice hover:bg-ice-tint focus-visible:outline-offset-0">
            {shown ? "Hide" : "Show"}
          </button>
        )}
      </div>
      {error ? <p id={`${id}-e`} className="text-sm font-medium text-rust">{error}</p> : hint ? <p id={`${id}-h`} className="text-sm text-ink-muted">{hint}</p> : null}
    </div>
  );
}

function Heading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-3xl font-medium tracking-tight text-ink lg:text-center lg:text-4xl">{title}</h1>
      <p className="mt-2 text-ink-muted lg:text-center lg:text-lg">{subtitle}</p>
    </div>
  );
}

/** Step 2 header: the role picked in step 1, with a way back. */
function ChosenRole({ role, onChange }: { role: Role; onChange: () => void }) {
  const r = ROLES.find((x) => x.role === role)!;
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line p-2 pr-3">
      <RoleArt role={r.art} className="h-12 w-20 shrink-0 rounded-lg" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-ink">{r.title}</span>
        <span className="block text-xs text-ink-muted">{r.body}</span>
      </span>
      <button type="button" onClick={onChange} className="min-h-11 rounded-lg px-3 text-sm font-medium text-ice hover:bg-ice-tint">Change</button>
    </div>
  );
}

const submitClass = "mt-2 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-ice px-5 text-base font-medium text-white transition-colors duration-150 hover:bg-ice-press active:scale-[0.98]";
const nameFromEmail = (email: string) => email.split("@")[0]!.replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

function useFinish(next: string | null) {
  const router = useRouter();
  const signIn = useDemo((s) => s.signIn);
  return (session: Session, home: string) => {
    signIn(session);
    router.push(next ?? home);
  };
}

/**
 * Email and password. Until Cognito is wired (docs/09), any valid email and a
 * password of 8+ characters signs in, as the role picked above.
 */
export function LoginForm({ next }: { next: string | null }) {
  const finish = useFinish(next);
  const [role, setRole] = useState<Role | null>(null);
  const [picked, setPicked] = useState<Role>("donor");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const registerHref = next ? `/register?next=${encodeURIComponent(next)}` : "/register";

  if (!role)
    return (
      <div>
        <Heading title="Welcome back" subtitle="First, who are you today?" />
        <RolePicker value={picked} onChange={setPicked} />
        <button type="button" onClick={() => setRole(picked)} className={`${submitClass} mt-5`}>Continue</button>
        <p className="pt-4 text-center text-sm text-ink-muted">
          New here? <Link href={registerHref} className="font-medium text-ink underline underline-offset-4 hover:text-ice">Create an account</Link>
        </p>
      </div>
    );

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "").trim();
    const password = String(f.get("password") ?? "");
    const found = { email: EMAIL.test(email) ? undefined : "Enter your email, like you@example.com.", password: password.length >= 8 ? undefined : "Passwords are at least 8 characters." };
    setErrors(found);
    if (found.email || found.password) return;
    const pick = ROLES.find((r) => r.role === role)!;
    const isOrg = role === "org";
    finish({ id: `${role}-${email}`, name: isOrg ? SAMPLE_ORG.name : role === "coordinator" ? "Blanket Run team" : nameFromEmail(email), role, orgId: isOrg ? SAMPLE_ORG.id : undefined }, pick.home);
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <Heading title="Log in" subtitle="Use the email you signed up with." />
      <ChosenRole role={role} onChange={() => setRole(null)} />
      <Field label="Email" name="email" type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" error={errors.email} autoFocus />
      <Field label="Password" name="password" type="password" autoComplete="current-password" error={errors.password} />
      <button type="submit" className={submitClass}>Log in</button>
      <p className="text-center text-sm text-ink-muted">
        New here? <Link href={registerHref} className="font-medium text-ink underline underline-offset-4 hover:text-ice">Create an account</Link>
      </p>
    </form>
  );
}

export function RegisterForm({ next }: { next: string | null }) {
  const finish = useFinish(next);
  const [role, setRole] = useState<Role | null>(null);
  const [picked, setPicked] = useState<Role>("donor");
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string }>({});
  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : "/login";

  if (!role)
    return (
      <div>
        <Heading title="Join Blanket Run" subtitle="How do you want to help?" />
        <RolePicker value={picked} onChange={setPicked} />
        <button type="button" onClick={() => setRole(picked)} className={`${submitClass} mt-5`}>Continue</button>
        <p className="pt-4 text-center text-sm text-ink-muted">
          Already have an account? <Link href={loginHref} className="font-medium text-ink underline underline-offset-4 hover:text-ice">Log in</Link>
        </p>
      </div>
    );

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name") ?? "").trim();
    const email = String(f.get("email") ?? "").trim();
    const password = String(f.get("password") ?? "");
    const found = {
      name: name.length >= 2 ? undefined : "Enter your name.",
      email: EMAIL.test(email) ? undefined : "Enter your email, like you@example.com.",
      password: password.length >= 8 ? undefined : "Use at least 8 characters.",
    };
    setErrors(found);
    if (found.name || found.email || found.password) return;
    const pick = ROLES.find((r) => r.role === role)!;
    // A new place account has no place yet: it goes on to add one.
    finish({ id: `${role}-${email}`, name, role }, role === "org" ? "/orgs/new" : pick.home);
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <Heading title="Create your account" subtitle={role === "org" ? "You'll add your place on the next screen." : "We'll send a code to check your email."} />
      <ChosenRole role={role} onChange={() => setRole(null)} />
      <Field label="Your name" name="name" autoComplete="name" error={errors.name} autoFocus />
      <Field label="Email" name="email" type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" error={errors.email} />
      <Field label="Password" name="password" type="password" autoComplete="new-password" error={errors.password} hint="At least 8 characters." />
      <button type="submit" className={submitClass}>Create account</button>
      <p className="text-center text-sm text-ink-muted">
        Already have an account? <Link href={loginHref} className="font-medium text-ink underline underline-offset-4 hover:text-ice">Log in</Link>
      </p>
    </form>
  );
}
