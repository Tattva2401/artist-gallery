import { boot } from "@/components/boot";
import { sharePage } from "@/lib/studio/sharing";
import localFont from "next/font/local";
import "./globals.css";
import { studio } from "@/lib/studio-content";

const inter = localFont({ src: "./fonts/inter-latin.woff2", preload: false, weight: "100 900", variable: "--font-inter" });
const playfair = localFont({ src: "./fonts/playfair-latin.woff2", weight: "400 900", variable: "--font-playfair" });

export const metadata = sharePage("/", studio.name + " | Paintings by " + studio.artistName, studio.galleryIntro);

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en-IN" data-look="seal" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:boot}}/></head><body className={inter.variable + " " + playfair.variable}>{children}</body></html>;
}
