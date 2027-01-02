import type { Metadata, Viewport } from "next";
import { fonts } from "@/lib/fonts";
import { Suspense } from "react";
import { Notices } from "@/components/notices";
import { Trail } from "@/components/back";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Sparkle Beauty and Cosmetics", template: "%s · Sparkle Beauty and Cosmetics" },
  description: "Wigs, braids, extensions, cosmetics, skincare and perfumes. Shop online or visit us in Kware, Pipeline, Nairobi.",
};

// The browser bar colour must be a literal; it is --color-brand-600 in app/globals.css.
export const viewport: Viewport = { themeColor: "#d0237a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fonts}>
      <body className="min-h-screen font-sans antialiased">{children}<Notices /><Suspense><Trail /></Suspense></body>
    </html>
  );
}
