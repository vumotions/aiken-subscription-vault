/* eslint-disable @typescript-eslint/no-require-imports -- a CommonJS preload, run by Node before any ESM */
// Preloaded by `pnpm vault` (tsx --require). Plain Node can't load
// "@meshsdk/core": its unused U5C/connectrpc dependency chain throws at
// require-time. The web app avoids this with a turbopack alias in
// next.config.ts; this hook gives the CLI the same stub.
const Module = require("module");
const path = require("path");

const stub = path.join(__dirname, "..", "stubs", "connectrpc.js");
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request.startsWith("@connectrpc/")) return stub;
  return resolve.call(this, request, ...rest);
};
