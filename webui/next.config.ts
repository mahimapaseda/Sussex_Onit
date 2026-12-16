import type { NextConfig } from "next";

// Prototype: every screen is client-side with in-memory demo data, so the
// default (non cache-components) rendering model is used.
const nextConfig: NextConfig = {
  output: "standalone",
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
