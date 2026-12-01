"use client";

import { Plus_Jakarta_Sans } from "next/font/google";
import { ErrorScreen } from "@/components/error-screen";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta" });

/** The root layout itself crashed: this replaces the whole page, so it brings its own html, font and styles. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="en" className={jakarta.variable}>
      <body className="min-h-screen font-sans antialiased">
        <title>Something went wrong · Sparkle Beauty & Cosmetics</title>
        <ErrorScreen error={error} home={{ href: "/", label: "Go to the shop" }} fullPage />
      </body>
    </html>
  );
}
