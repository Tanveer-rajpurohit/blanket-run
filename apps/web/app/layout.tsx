import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IM_Fell_English, IM_Fell_English_SC, Schibsted_Grotesk } from "next/font/google";
import "./globals.css";
import QueryProvider from "@/components/providers/QueryProvider";

// next/font downloads these at build time and serves them from our own origin.
const fell = IM_Fell_English({ weight: "400", subsets: ["latin"], variable: "--font-fell", display: "swap" });
const fellSc = IM_Fell_English_SC({ weight: "400", subsets: ["latin"], variable: "--font-fell-sc", display: "swap" });
const schibsted = Schibsted_Grotesk({ subsets: ["latin"], variable: "--font-schibsted", display: "swap" });
const plexMono = IBM_Plex_Mono({ weight: "500", subsets: ["latin"], variable: "--font-plex-mono", display: "swap" });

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

export const viewport: Viewport = { themeColor: "#eef2f4", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fell.variable} ${fellSc.variable} ${schibsted.variable} ${plexMono.variable}`}>
      <body>
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
