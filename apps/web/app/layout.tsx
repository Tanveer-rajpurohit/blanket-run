import type { Metadata, Viewport } from "next";
import { Figtree, Funnel_Display, Geist_Mono } from "next/font/google";
import "./globals.css";
import QueryProvider from "@/components/providers/QueryProvider";
import DemoProvider from "@/components/app/DemoProvider";
import Snowfall from "@/components/app/Snowfall";

// next/font downloads these at build time and serves them from our own origin.
// Figtree for text, Funnel Display for headings, Geist Mono for codes. All SIL OFL 1.1.
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" });
const funnel = Funnel_Display({ subsets: ["latin"], variable: "--font-funnel", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

const title = "Blanket Run | Every blanket, the right shelter, tonight";
const description =
  "A winter map of drop points and night shelters. Find where to give blankets and jackets near you, and what shelters are short of tonight.";

export const metadata: Metadata = {
  title: { default: title, template: "%s | Blanket Run" },
  description,
  applicationName: "Blanket Run",
  openGraph: { title, description, siteName: "Blanket Run", type: "website" },
  robots: { index: process.env.NODE_ENV === "production" },
};

export const viewport: Viewport = { themeColor: "#ffffff", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${figtree.variable} ${funnel.variable} ${geistMono.variable}`}>
      <body>
        <QueryProvider>
          <DemoProvider>{children}</DemoProvider>
          <Snowfall />
        </QueryProvider>
      </body>
    </html>
  );
}
