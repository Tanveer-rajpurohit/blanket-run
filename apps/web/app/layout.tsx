import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./globals.css";
import QueryProvider from "@/components/providers/QueryProvider";

const title = "Blanket Run | Every blanket, the right shelter, tonight";
const description =
  "A live volunteer board that matches donated blankets and jackets to shelter needs on cold nights, with no double claims.";

export const metadata: Metadata = {
  title: { default: title, template: "%s | Blanket Run" },
  description,
  applicationName: "Blanket Run",
  openGraph: { title, description, siteName: "Blanket Run", type: "website" },
  robots: { index: process.env.NODE_ENV === "production" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
