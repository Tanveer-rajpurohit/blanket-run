import type { Metadata } from "next";
import WinterMap from "@/components/atlas/WinterMap";

export const metadata: Metadata = { title: "Map" };

export default async function MapPage({ searchParams }: { searchParams: Promise<{ place?: string | string[] }> }) {
  const { place } = await searchParams;
  return (
    <>
      <a className="skip-link" href="#nearby">Skip to nearby places</a>
      <main>
        <WinterMap initialPlaceId={typeof place === "string" ? place : null} />
      </main>
    </>
  );
}
