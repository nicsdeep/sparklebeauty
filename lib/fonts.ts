import { Cantarell } from "next/font/google";
import localFont from "next/font/local";

// The two fonts Nicholas approved on 2026-12-25 (option H). Used through --font-sans and
// --font-display in app/globals.css; nothing else names a font.
// Text, labels and tables: Cantarell (Regular and Bold are the only weights it has).
const text = Cantarell({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-text" });
// Headings and large figures: Universalis ADF Std Bold (GPL with the font exception; licence beside the file).
const display = localFont({ src: "../app/fonts/UniversalisADFStd-Bold.woff2", weight: "700", variable: "--font-heading" });

/** Class names for <html>: they define the two font variables. */
export const fonts = `${text.variable} ${display.variable}`;
