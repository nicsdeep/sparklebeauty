import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets checkout and POS send larger cart payloads to server actions.
  experimental: { serverActions: { bodySizeLimit: "1mb" } },
  // /devCH reads the completeness tracker at request time, so the file ships with that page.
  outputFileTracingIncludes: { "/devCH": ["./docs/COMPLETENESS.md"] },
  // Admin pages removed when the admin was simplified (2026-12-15); old links and bookmarks still land.
  // The POS's offline helper may answer for the whole admin, though its file sits at the top level.
  async headers() {
    return [{ source: "/pos-sw.js", headers: [{ key: "Service-Worker-Allowed", value: "/admin" }, { key: "Cache-Control", value: "no-cache" }] }];
  },
  async redirects() {
    return [
      { source: "/admin/retail", destination: "/admin/reports?tab=sales", permanent: true },
      { source: "/admin/categories", destination: "/admin/products", permanent: true },
    ];
  },
};

export default nextConfig;
