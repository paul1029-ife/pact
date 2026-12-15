import type { NextConfig } from "next";

// @anchor-lang/core's browser bundle keeps a Node-only `AnchorProvider.env()`
// path that requires "fs". Pact never calls it in the browser, so stub it.
const nextConfig: NextConfig = {
  // The share-image route reads these at runtime; make sure deployments include them.
  outputFileTracingIncludes: { "/api/insights/og": ["./src/assets/fonts/**"] },
  turbopack: {
    resolveAlias: { fs: { browser: "./src/lib/empty-module.ts" } },
  },
  webpack(config, { isServer }) {
    if (!isServer) {
      config.resolve.fallback = { ...config.resolve.fallback, fs: false };
    }
    return config;
  },
};

export default nextConfig;
