import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  output: "standalone",
  serverExternalPackages: ["pg", "@prisma/adapter-pg", "sql.js"],
  outputFileTracingIncludes: {
    "/api/flashcards/import-apkg": ["./node_modules/sql.js/dist/sql-wasm.wasm"],
  },
  cacheComponents: true,
  partialPrefetching: true,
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
