import type { Metadata } from "next";
import ReviewQueue from "@/components/screens/ReviewQueue";

export const metadata: Metadata = { title: "Review" };

export default function AdminPage() {
  return <ReviewQueue />;
}
