import type { Metadata } from "next";
import OrgForm from "@/components/screens/OrgForm";

export const metadata: Metadata = { title: "Register your organisation" };

export default function NewOrgPage() {
  return <OrgForm />;
}
