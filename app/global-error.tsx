"use client";

import { fonts } from "@/lib/fonts";
import { ErrorScreen } from "@/components/error-screen";
import "./globals.css";

/** The root layout itself crashed: this replaces the whole page, so it brings its own html, font and styles. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="en" className={fonts}>
      <body className="min-h-screen font-sans antialiased">
        <title>Something went wrong · Sparkle Beauty and Cosmetics</title>
        <ErrorScreen error={error} home={{ href: "/", label: "Go to the shop" }} fullPage />
      </body>
    </html>
  );
}
