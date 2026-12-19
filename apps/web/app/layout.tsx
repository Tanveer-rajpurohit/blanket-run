import type { Metadata, Viewport } from "next";
import { Figtree, Funnel_Display, Geist_Mono, Newsreader } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import QueryProvider from "@/components/providers/QueryProvider";
import DemoProvider from "@/components/app/DemoProvider";
import Snowfall from "@/components/app/Snowfall";

// next/font downloads these at build time and serves them from our own origin.
// Figtree for text, Funnel Display for headings, Geist Mono for codes, Newsreader for the landing story. All SIL OFL 1.1.
// Garamondt, the handwriting on the shelter's note, is from fonderie.download (licence beside the file).
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" });
const funnel = Funnel_Display({ subsets: ["latin"], variable: "--font-funnel", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });
const newsreader = Newsreader({ subsets: ["latin"], variable: "--font-newsreader", display: "swap", axes: ["opsz"] });
const garamondt = localFont({ src: "./fonts/Garamondt-Italic.otf", variable: "--font-hand", display: "swap", declarations: [{ prop: "ascent-override", value: "82%" }, { prop: "descent-override", value: "28%" }] });

const title = "Blanket Run | Someone sleeps warm tonight, because of you";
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
    <html lang="en" className={`${figtree.variable} ${funnel.variable} ${geistMono.variable} ${newsreader.variable} ${garamondt.variable}`}>
      <body>
        <QueryProvider>
          <DemoProvider>{children}</DemoProvider>
          <Snowfall />
        </QueryProvider>
      </body>
    </html>
  );
}
