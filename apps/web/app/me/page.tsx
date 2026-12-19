import type { Metadata } from "next";
import MyOffers from "@/components/screens/MyOffers";

export const metadata: Metadata = { title: "My offers" };

export default function MyOffersPage() {
  return <MyOffers />;
}
