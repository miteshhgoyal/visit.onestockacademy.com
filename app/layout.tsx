import type { Metadata } from "next";
import { Manrope, DM_Sans } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { THEME_BOOT_SCRIPT } from "@/components/theme-mode";

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-manrope",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-dm-sans",
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://visit.onestockacademy.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  alternates: { canonical: "/" },
  title: {
    default: "One Stock Academy - Live Trading Guidance & Masterclass",
    template: "%s | One Stock Academy",
  },
  description:
    "Master institutional price action, asymmetric risk management, and live chart execution with One Stock Academy. Apply for programme guidance.",
  icons: {
    icon: "/brand/logo-icon.webp",
    shortcut: "/brand/logo-icon.webp",
    apple: "/brand/logo-icon.webp",
  },
  openGraph: {
    title: "One Stock Academy - Live Trading Guidance",
    description:
      "Master institutional price action, asymmetric risk management, and live chart execution with One Stock Academy.",
    type: "website",
    url: SITE_URL,
    siteName: "One Stock Academy",
  },
  twitter: {
    card: "summary_large_image",
    title: "One Stock Academy - Live Trading Guidance",
    description:
      "Master institutional price action, asymmetric risk management, and live chart execution with One Stock Academy.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en-GB"
      suppressHydrationWarning
      className={`${manrope.variable} ${dmSans.variable} h-full antialiased`}
    >
      <head>
        {/* Zero-flash admin theme initializer (does not affect public page) */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col font-body bg-lightBg text-textDark">
        {children}
      </body>
    </html>
  );
}