// Derive on-chain identifiers from the compiled Aiken blueprint (plutus.json,
// written by scripts/build-contracts.sh with member_nft's parameter applied).
//
// Two scripts, so each transaction pays the reference-script fee only for the
// code it runs:
//   - vault       spend validator; its hash is the vault address
//   - member_nft  Member-NFT policy (mint) + Withdraw-Zero batch check; its
//                 hash is both the policy id and the batch's stake credential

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

/**
 * A validator's code and hash.
 *
 * The hash MUST be computed the same way MeshTxBuilder hashes a script
 * internally: raw blueprint bytes normalized to "DoubleCBOR" first, then
 * deserialized and hashed. The higher-level `resolveScriptHash()` /
 * `serializePlutusScript()` helpers from `@meshsdk/core` skip that step and
 * silently produce a DIFFERENT hash for the same script, which would build
 * the vault address from the wrong credential (funds sent there could never
 * be unlocked). It is also checked against the hash Aiken itself recorded.
 */
function scriptOf(title: string): { code: string; hash: string } {
  const v = blueprint.validators.find((x) => x.title === title);
  if (!v) throw new Error(`plutus.json has no validator ${title}`);
  const normalized = normalizePlutusScript(v.compiledCode, "DoubleCBOR");
  const cbor = deserializePlutusScript(normalized, "V3").toCbor().toString();
  const hash = toScriptRef({ code: cbor, version: "V3" }).hash().toString();
  if (hash !== v.hash) throw new Error(`${title}: derived hash ${hash} ≠ blueprint ${v.hash}`);
  return { code: v.compiledCode, hash };
}

export const VAULT_SCRIPT = scriptOf("vault.vault.spend");
export const MEMBER_SCRIPT = scriptOf("member_nft.member_nft.mint");

export const VAULT_HASH = VAULT_SCRIPT.hash;
/** Member-NFT policy id (== member_nft script hash). */
export const POLICY_ID = MEMBER_SCRIPT.hash;

/** Bech32 address where vault UTxOs live. */
export const VAULT_ADDRESS = buildEnterpriseAddress(NETWORK_ID, VAULT_HASH, CredentialType.ScriptHash)
  .toAddress()
  .toBech32();

/** Reward (stake) address the Withdraw-Zero batch withdraws 0 from. */
export const REWARD_ADDRESS = serializeRewardAddress(POLICY_ID, true, NETWORK_ID);

// script-ids.ts hard-codes these for the lightweight UI paths; refuse to build
// transactions against identifiers the UI would not be reading.
if (VAULT_HASH !== ids.VAULT_HASH || POLICY_ID !== ids.POLICY_ID || VAULT_ADDRESS !== ids.VAULT_ADDRESS) {
  throw new Error("lib/script-ids.ts is out of date with plutus.json — update it to the derived values");
}
