// The validators' on-chain identifiers as plain strings, so UI code that only
// needs to display or query them doesn't load the Cardano serialization stack.
// blueprint.ts derives the same values from plutus.json and throws if they
// ever drift apart (e.g. after recompiling without updating here).

/** Hash of the vault (spend) script. */
export const VAULT_HASH = "6f1496a473dfc0aa17ded39fa873980b1599a59ef0fb1fbdbcca0595";
/** Member-NFT policy id (the member_nft script, parameterised by VAULT_HASH). */
export const POLICY_ID = "ae3765ab2dc80b9d3c5b0815a2f71a71bbc452de3e259336b9252830";
/** Preprod enterprise address holding vault UTxOs. */
export const VAULT_ADDRESS = "addr_test1wph3f94yw00up2shmmfel2rnnq93txd9nmc0k8aahn9qt9g9zu9hy";

/**
 * UTxOs publishing each script as a reference script (created by
 * `pnpm vault deploy-refs`). Both sit at VAULT_ADDRESS with no datum, which
 * the spend handler rejects, so they can never be spent or removed.
 */
export const REF_SCRIPTS = {
  vault: { txHash: "1372e4ccd434c1b65c0935cbe8006878ed03a81f2d68e0f063e744e2e740983f", outputIndex: 0 },
  member: { txHash: "1372e4ccd434c1b65c0935cbe8006878ed03a81f2d68e0f063e744e2e740983f", outputIndex: 1 },
} as const;
