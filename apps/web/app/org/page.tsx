import type { Metadata } from "next";
import OrgDashboard from "@/components/screens/OrgDashboard";

export const metadata: Metadata = { title: "My place" };

export default function OrgPage() {
  return <OrgDashboard />;
}
