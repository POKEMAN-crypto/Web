import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // The binders page became the collection page.
  async redirects() {
    return [
      { source: "/binders", destination: "/collection", permanent: false },
      // Searching is part of the sets page now.
      { source: "/search", destination: "/sets", permanent: false },
    ];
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
