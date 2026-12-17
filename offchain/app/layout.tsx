import type { Metadata } from "next";
import { Onest } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import { Providers } from "./providers";
import { SiteFooter } from "@/components/site-footer";

// General Sans sets display + controls; Onest runs body text (getlayers v2).
const generalSans = localFont({
  src: [
    { path: "./fonts/general-sans/general-sans-regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/general-sans/general-sans-medium.woff2", weight: "500", style: "normal" },
    { path: "./fonts/general-sans/general-sans-semibold.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-general-sans",
  display: "swap",
});

const onest = Onest({
  subsets: ["latin", "latin-ext"],
  variable: "--font-onest",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Subscription Vault",
  description: "Decentralized subscription protocol on Cardano — Aiken + MeshJS",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${generalSans.variable} ${onest.variable}`}>
      <body>
        <Providers>
          {children}
          <SiteFooter />
        </Providers>
      </body>
    </html>
  );
}
