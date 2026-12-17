// Derive on-chain addresses from the compiled Aiken blueprint (plutus.json).
// The validator is multi-purpose, so one script hash serves as:
//   - the vault spend address (payment credential)
//   - the member-NFT policy id (mint)
//   - the reward/stake address used by the Withdraw-Zero batch trick

import {
  resolveScriptHash,
  serializePlutusScript,
  serializeRewardAddress,
} from "@meshsdk/core";
import blueprint from "../plutus.json";
import { NETWORK_ID } from "./constants";

// All handlers compile to the same script; take the first validator's code.
export const COMPILED_CODE = blueprint.validators[0].compiledCode;

export const PLUTUS_SCRIPT = {
  code: COMPILED_CODE,
  version: "V3" as const,
};

/** Script hash — doubles as the member-NFT policy id. */
export const SCRIPT_HASH = resolveScriptHash(COMPILED_CODE, "V3");
export const POLICY_ID = SCRIPT_HASH;

/** Bech32 address where vault UTxOs live. */
export const VAULT_ADDRESS = serializePlutusScript(
  PLUTUS_SCRIPT,
  undefined,
  NETWORK_ID,
).address;

/** Reward (stake) address for the withdraw-zero batch validator. */
export const REWARD_ADDRESS = serializeRewardAddress(
  SCRIPT_HASH,
  true, // isScriptHash
  NETWORK_ID,
);
