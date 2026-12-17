// CJS mirror of lib/blueprint.ts for the CLI scripts in scripts/ — kept in
// sync with it (same DoubleCBOR-normalized hash, same address construction).
const Module = require("module");
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request.startsWith("@connectrpc/")) {
    return require.resolve(__dirname + "/stubs/connectrpc.js");
  }
  return origResolve.call(this, request, ...rest);
};

const path = require("path");
const fs = require("fs");
const PNPM = path.join(__dirname, "node_modules", ".pnpm");
const find = (prefix) => {
  const dirs = fs.readdirSync(PNPM).filter((d) => d.startsWith(prefix));
  return path.join(PNPM, dirs[0], "node_modules");
};
const {
  buildEnterpriseAddress,
  CredentialType,
  deserializePlutusScript,
  normalizePlutusScript,
  toScriptRef,
} = require(path.join(find("@meshsdk+core-cst@2.0.1"), "@meshsdk/core-cst"));
const { serializeRewardAddress } = require(
  path.join(find("@meshsdk+core@2.0.1"), "@meshsdk/core"),
);

const blueprint = JSON.parse(fs.readFileSync(path.join(__dirname, "plutus.json"), "utf8"));
const COMPILED_CODE = blueprint.validators[0].compiledCode;
const PLUTUS_SCRIPT = { code: COMPILED_CODE, version: "V3" };

const normalizedCode = normalizePlutusScript(COMPILED_CODE, "DoubleCBOR");
const scriptCbor = deserializePlutusScript(normalizedCode, "V3").toCbor().toString();
const SCRIPT_HASH = toScriptRef({ code: scriptCbor, version: "V3" }).hash().toString();
const POLICY_ID = SCRIPT_HASH;
const NETWORK_ID = 0;
const VAULT_ADDRESS = buildEnterpriseAddress(NETWORK_ID, SCRIPT_HASH, CredentialType.ScriptHash)
  .toAddress()
  .toBech32();
const REWARD_ADDRESS = serializeRewardAddress(SCRIPT_HASH, true, NETWORK_ID);

module.exports = { PLUTUS_SCRIPT, SCRIPT_HASH, POLICY_ID, VAULT_ADDRESS, REWARD_ADDRESS };
