// Stub out @connectrpc/* (pulled in only by MeshJS's unused U5C provider;
// we only use KoiosProvider) before requiring anything from @meshsdk — same
// fix as next.config.ts's turbopack.resolveAlias, applied at the Node level.
const Module = require("module");
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request.startsWith("@connectrpc/")) {
    return require.resolve(__dirname + "/../stubs/connectrpc.js");
  }
  return origResolve.call(this, request, ...rest);
};

const fs = require("fs");
const { MeshWallet } = require(__dirname + "/../node_modules/.pnpm/@meshsdk+wallet@2.0.1_@harmoniclabs+bytestring@1.0.0/node_modules/@meshsdk/wallet");
const { MeshTxBuilder } = require(__dirname + "/../node_modules/.pnpm/@meshsdk+transaction@2.0.1_@harmoniclabs+bytestring@1.0.0/node_modules/@meshsdk/transaction");
const { KoiosProvider } = require(__dirname + "/../node_modules/.pnpm/@meshsdk+provider@1.9.2_@bufbuild+protobuf@2.17.0_@harmoniclabs+bytestring@1.0.0/node_modules/@meshsdk/provider");

console.log("OK: MeshWallet, MeshTxBuilder, KoiosProvider all loaded");

(async () => {
  const mnemonic = fs.readFileSync("/tmp/vault-wallet-seed.txt", "utf8").trim().split(" ");
  const wallet = new MeshWallet({ networkId: 0, key: { type: "mnemonic", words: mnemonic } });
  await wallet.init();
  const addr = await wallet.getChangeAddress();
  console.log("WALLET ADDR:", addr);
  const provider = new KoiosProvider("preprod");
  const utxos = await provider.fetchAddressUTxOs(addr);
  console.log("UTXOS:", utxos.length, utxos.map(u => u.input.txHash + "#" + u.input.outputIndex));
})().catch(e => { console.error("ERR", e); process.exit(1); });
