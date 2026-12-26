import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets checkout and POS send larger cart payloads to server actions.
  experimental: { serverActions: { bodySizeLimit: "1mb" } },
  // /devCH reads the completeness tracker at request time, so the file ships with that page.
  outputFileTracingIncludes: { "/devCH": ["./docs/COMPLETENESS.md"] },
  // Admin pages removed when the admin was simplified (2026-12-15); old links and bookmarks still land.
  async redirects() {
    return [
      { source: "/admin/retail", destination: "/admin/reports?tab=sales", permanent: true },
      { source: "/admin/categories", destination: "/admin/products", permanent: true },
    ];
  },
};

export default nextConfig;
