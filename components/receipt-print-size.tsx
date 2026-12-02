"use client";

import { useEffect, useRef } from "react";

/**
 * Prints the receipt it sits in on a till-roll page: 80 mm wide and exactly as long as the receipt,
 * with no margins, whether printing starts from the Print button or the browser's own menu.
 * Browsers need a page length up front, so just before printing this measures the slip at 80 mm and
 * sets `@page receipt` to that length (globals.css puts the receipt on that page and hides the rest).
 */
export function ReceiptPrintSize() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const style = document.createElement("style");
    const before = () => {
      const slip = ref.current?.closest<HTMLElement>(".receipt-print");
      const article = slip?.querySelector("article");
      if (!slip || !article) return;
      const width = slip.style.width;
      slip.style.width = "80mm";
      const mm = Math.ceil((article.getBoundingClientRect().height * 25.4) / 96) + 2;
      slip.style.width = width;
      style.textContent = `@page receipt { size: 80mm ${mm}mm; margin: 0; }`;
      document.head.appendChild(style);
    };
    const after = () => style.remove();
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => { window.removeEventListener("beforeprint", before); window.removeEventListener("afterprint", after); after(); };
  }, []);
  return <span ref={ref} hidden />;
}
