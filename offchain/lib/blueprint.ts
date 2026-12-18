// Derive on-chain addresses from the compiled Aiken blueprint (plutus.json).
// The validator is multi-purpose, so one script hash serves as:
//   - the vault spend address (payment credential)
//   - the member-NFT policy id (mint)
//   - the reward/stake address used by the Withdraw-Zero batch trick

import {
  CredentialType,
  buildEnterpriseAddress,
  deserializePlutusScript,
  normalizePlutusScript,
  toScriptRef,
} from "@meshsdk/core-cst";
import { serializeRewardAddress } from "@meshsdk/core";
import blueprint from "../plutus.json";
import { NETWORK_ID } from "./constants";
import * as ids from "./script-ids";

// All handlers compile to the same script; take the first validator's code.
export const COMPILED_CODE = blueprint.validators[0].compiledCode;

export const PLUTUS_SCRIPT = {
  code: COMPILED_CODE,
  version: "V3" as const,
};

/**
 * Script hash — doubles as the member-NFT policy id.
 *
 * MUST be computed the same way MeshTxBuilder hashes an attached script
 * internally: raw blueprint bytes normalized to "DoubleCBOR" first, then
 * deserialized and hashed. The higher-level `resolveScriptHash()` /
 * `serializePlutusScript()` helpers from `@meshsdk/core` skip that
 * normalization step and silently produce a DIFFERENT hash for the exact same
 * script. That mismatch is two bugs in one: every mint fails on-chain with
 * "policy id ... does not match the script's hash ...", AND — the dangerous
 * one — the vault's spend address would be built from the wrong payment
 * credential, so ADA sent there could never be unlocked by the real
 * validator. Verified against the live transaction builder before relying on
 * this (see plans/261217-2238-aiken-subscription-vault for the trace).
 */
const normalizedCode = normalizePlutusScript(COMPILED_CODE, "DoubleCBOR");
const scriptCbor = deserializePlutusScript(normalizedCode, "V3").toCbor().toString();
export const SCRIPT_HASH = toScriptRef({ code: scriptCbor, version: "V3" })
  .hash()
  .toString();
export const POLICY_ID = SCRIPT_HASH;

/** Bech32 address where vault UTxOs live — built directly from the verified
 *  script hash above, not through `serializePlutusScript` (same bug). */
export const VAULT_ADDRESS = buildEnterpriseAddress(
  NETWORK_ID,
  SCRIPT_HASH,
  CredentialType.ScriptHash,
)
  .toAddress()
  .toBech32();

/** Reward (stake) address for the withdraw-zero batch validator. */
export const REWARD_ADDRESS = serializeRewardAddress(
  SCRIPT_HASH,
  true, // isScriptHash
  NETWORK_ID,
);

// script-ids.ts hard-codes these for the lightweight UI paths; refuse to build
// transactions against an address the UI would not be reading.
if (SCRIPT_HASH !== ids.SCRIPT_HASH || VAULT_ADDRESS !== ids.VAULT_ADDRESS) {
  throw new Error("lib/script-ids.ts is out of date with plutus.json — update it to the derived values");
}
