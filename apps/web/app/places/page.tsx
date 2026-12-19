import type { Metadata } from "next";
import Places from "@/components/places/Places";

export const metadata: Metadata = { title: "Places" };

export default function PlacesPage() {
  return <Places />;
}
