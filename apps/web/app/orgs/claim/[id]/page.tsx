import type { Metadata } from "next";
import OrgForm from "@/components/screens/OrgForm";

export const metadata: Metadata = { title: "Claim your place" };

export default async function ClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OrgForm claimId={id} />;
}
