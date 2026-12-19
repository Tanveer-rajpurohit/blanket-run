import type { Metadata } from "next";
import GiveWhere from "@/components/places/GiveWhere";

export const metadata: Metadata = { title: "Give blankets" };

export default function GiveWherePage() {
  return <GiveWhere />;
}
