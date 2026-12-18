// The validators' on-chain identifiers as plain strings, so UI code that only
// needs to display or query them doesn't load the Cardano serialization stack.
// blueprint.ts derives the same values from plutus.json and throws if they
// ever drift apart (e.g. after recompiling without updating here).

/** Hash of the vault (spend) script. */
export const VAULT_HASH = "6f1496a473dfc0aa17ded39fa873980b1599a59ef0fb1fbdbcca0595";
/** Member-NFT policy id (the member_nft script, parameterised by VAULT_HASH). */
export const POLICY_ID = "a482a5500a7a7ccec1b49a7f8bb0792e6be8d05f37e842cd3187d02c";
/** Preprod enterprise address holding vault UTxOs. */
export const VAULT_ADDRESS = "addr_test1wph3f94yw00up2shmmfel2rnnq93txd9nmc0k8aahn9qt9g9zu9hy";

/**
 * UTxOs publishing each script as a reference script (created by
 * `pnpm vault deploy-refs`). Both sit at VAULT_ADDRESS with no datum, which
 * the spend handler rejects, so they can never be spent or removed.
 */
export const REF_SCRIPTS = {
  vault: { txHash: "318076d0097576003f0954bb01cfaa172c9a2a3aea82e15e09aa89d12d8bc4c7", outputIndex: 0 },
  member: { txHash: "318076d0097576003f0954bb01cfaa172c9a2a3aea82e15e09aa89d12d8bc4c7", outputIndex: 1 },
} as const;
