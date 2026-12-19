import type { Metadata } from "next";
import OrgForm from "@/components/screens/OrgForm";

export const metadata: Metadata = { title: "Add your place" };

export default function NewOrgPage() {
  return <OrgForm />;
}
