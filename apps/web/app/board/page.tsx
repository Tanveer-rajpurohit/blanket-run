import type { Metadata } from "next";
import RunsBoard from "@/components/screens/RunsBoard";

export const metadata: Metadata = { title: "Runs tonight" };

export default function BoardPage() {
  return <RunsBoard />;
}
