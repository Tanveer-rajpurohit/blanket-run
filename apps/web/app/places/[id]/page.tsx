import type { Metadata } from "next";
import PlaceDetail from "@/components/places/PlaceDetail";

export const metadata: Metadata = { title: "Place" };

export default async function PlacePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PlaceDetail id={id} />;
}
