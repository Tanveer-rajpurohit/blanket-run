import type { Metadata } from "next";
import Give from "@/components/screens/Give";

export const metadata: Metadata = { title: "Offer items" };

export default async function GivePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Give orgId={id} />;
}
