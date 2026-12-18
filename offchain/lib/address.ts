// Payment key hash of a Shelley bech32 address, without loading Mesh.
// Shelley address bytes: 1 header byte, then the 28-byte payment credential.

const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";

function bech32Bytes(addr: string): Uint8Array {
  const s = addr.toLowerCase();
  const sep = s.lastIndexOf("1");
  if (sep < 1) throw new Error("not a bech32 address");
  const words = [...s.slice(sep + 1, -6)].map((c) => {
    const v = CHARSET.indexOf(c);
    if (v < 0) throw new Error("not a bech32 address");
    return v;
  });
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  for (const w of words) {
    acc = (acc << 5) | w;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 0xff);
    }
  }
  return Uint8Array.from(out);
}

/** Same value as Mesh's `deserializeAddress(addr).pubKeyHash` for base and
 *  enterprise addresses with a key payment credential. */
export function pubKeyHashOf(addr: string): string {
  const bytes = bech32Bytes(addr);
  const type = bytes[0] >> 4;
  if (type > 7 || type % 2 === 1 || bytes.length < 29) throw new Error("address has no payment key hash");
  return Array.from(bytes.slice(1, 29), (b) => b.toString(16).padStart(2, "0")).join("");
}
