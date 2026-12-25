import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { studio } from "@/lib/studio-content";

const inter = localFont({ src: "./fonts/inter-latin.woff2", weight: "100 900", variable: "--font-inter" });
const playfair = localFont({ src: "./fonts/playfair-latin.woff2", weight: "400 900", variable: "--font-playfair" });

export const metadata: Metadata = {
  title: studio.name + " | Paintings by " + studio.artistName,
  description: studio.galleryIntro,
  ...(process.env.STUDIO_URL && {
    metadataBase: new URL(process.env.STUDIO_URL),
    openGraph: { siteName: studio.name, description: studio.galleryIntro, images: [studio.logoSrc] },
  }),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en-IN"><body className={inter.variable + " " + playfair.variable}>{children}</body></html>;
}
