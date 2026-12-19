import type { Metadata } from "next";
import SignIn from "@/components/screens/SignIn";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  // Only same-site paths, so a crafted link can't send someone off-site after sign-in.
  const target = typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : null;
  return <SignIn next={target} />;
}
