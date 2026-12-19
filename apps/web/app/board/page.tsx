import type { Metadata } from "next";
import RunsBoard from "@/components/screens/RunsBoard";

export const metadata: Metadata = { title: "Deliveries tonight" };

export default function BoardPage() {
  return <RunsBoard />;
}
