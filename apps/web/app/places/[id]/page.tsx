import type { Metadata } from "next";
import { demoOrgs } from "@repo/domain";
import PlaceDetail from "@/components/places/PlaceDetail";

type Props = { params: Promise<{ id: string }> };

// Names come from the seeded set the backend also loads; a place added later keeps the generic title.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: demoOrgs.find((o) => o.id === id)?.name ?? "Place" };
}

export default async function PlacePage({ params }: Props) {
  const { id } = await params;
  return <PlaceDetail id={id} />;
}
