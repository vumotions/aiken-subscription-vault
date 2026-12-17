import type { NextConfig } from "next";

// MeshJS pulls in WASM (cardano-serialization-lib); enable the webpack
// experiments it needs and transpile the packages for the Next bundler.
const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@meshsdk/core", "@meshsdk/react", "@meshsdk/common"],
  // Turbopack (Next 16 default) resolves pnpm's non-hoisted layout and WASM
  // natively, which webpack trips over for libsodium's relative .mjs import.
  turbopack: {},
};

export default nextConfig;
