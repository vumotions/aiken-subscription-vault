import type { NextConfig } from "next";

// MeshJS pulls in WASM (cardano-serialization-lib); enable the webpack
// experiments it needs and transpile the packages for the Next bundler.
const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Let the dev server answer through a Cloudflare quick tunnel (shared
  // previews); Next blocks cross-origin dev resources otherwise.
  allowedDevOrigins: ["*.trycloudflare.com"],
  transpilePackages: ["@meshsdk/core", "@meshsdk/react", "@meshsdk/common"],
  // Turbopack (Next 16 default) resolves pnpm's non-hoisted layout and WASM
  // natively, which webpack trips over for libsodium's relative .mjs import.
  turbopack: {
    // MeshJS's U5C/UTxORPC provider drags @connectrpc (with an incompatible
    // @bufbuild/protobuf) into the client bundle. We only use KoiosProvider,
    // never U5C, so stub @connectrpc to an empty module to keep it out.
    resolveAlias: {
      "@connectrpc/connect": "./stubs/connectrpc.js",
      "@connectrpc/connect-web": "./stubs/connectrpc.js",
      "@connectrpc/connect-node": "./stubs/connectrpc.js",
    },
  },
};

export default nextConfig;
