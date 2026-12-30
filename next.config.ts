import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Read from disk while printing, so a deployment has to be told to bring them along.
  outputFileTracingIncludes: { "/api/print/*": ["./assets/fonts/*"] },
  experimental: {
    // Uploads and imports pass through the owner check, which would otherwise cut them short.
    proxyClientMaxBodySize: "210mb",
    serverActions: { bodySizeLimit: "8mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
