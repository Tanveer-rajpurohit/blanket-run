import type { Metadata } from "next";
import MyRuns from "@/components/screens/MyRuns";

export const metadata: Metadata = { title: "My deliveries" };

export default function MyRunsPage() {
  return <MyRuns />;
}
