import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Texturina } from "next/font/google";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

const heading = Texturina({ subsets: ["latin"], axes: ["opsz"], variable: "--font-heading" });
const body = Instrument_Sans({ subsets: ["latin"], axes: ["wdth"], variable: "--font-body" });

const description =
  "Journal your café walks, pub crawls and food marathons around New Delhi, and borrow other people's.";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : "http://localhost:3000"),
  ),
  title: { default: "brewing: food trails around New Delhi", template: "%s | brewing" },
  description,
  openGraph: { siteName: "brewing", description, type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fbf6" },
    { media: "(prefers-color-scheme: dark)", color: "#0d1a18" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${heading.variable} ${body.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="btn btn-ribbon sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:py-2 focus:pr-7 focus:pl-4"
        >
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
