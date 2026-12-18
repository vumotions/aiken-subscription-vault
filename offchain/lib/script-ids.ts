// The validator's on-chain identifiers as plain strings, so UI code that only
// needs to display or query them doesn't load the Cardano serialization stack.
// blueprint.ts derives the same values from plutus.json and throws if they
// ever drift apart (e.g. after recompiling the validator without updating here).

/** Script hash of the multi-purpose validator; doubles as the member-NFT policy id. */
export const SCRIPT_HASH = "96d02c24fac612446a45a58521d7eac7ca6666b11437c9c12caaae7e";
export const POLICY_ID = SCRIPT_HASH;
/** Preprod enterprise address holding vault UTxOs. */
export const VAULT_ADDRESS = "addr_test1wztdqtpyltrpy3r2gkjc2gwhatru5enxky2r0jwp9j42ulsc5p5nq";
