import { DataTexture, FloatType, NearestFilter, RGBAFormat } from "three"

/**
 * The per-shard pose `DataTexture` (section 10): 3 texels wide, one row per
 * shard — `[pos.xyz, scale]`, `[quat.xyzw]`, `[alpha, settled, 0, 0]`,
 * `NearestFilter` so the vertex shader's `texelFetch` reads exact rows.
 *
 * This port only ever ships the settled/rest pose (see assemble-sequence.ts's
 * header), so every row is written once to the identity pose — no offset
 * beyond the letter's own Object3D transform, no rotation, full alpha,
 * settled. `writeRestPose` exists as the one call site; a future `play`
 * wire-up would add a per-frame writer alongside it, not replace it.
 */
export function createShardTexture(shardCount: number): DataTexture {
  const rows = Math.max(1, shardCount)
  const data = new Float32Array(rows * 3 * 4)
  const texture = new DataTexture(data, 3, rows, RGBAFormat, FloatType)
  texture.minFilter = NearestFilter
  texture.magFilter = NearestFilter
  texture.generateMipmaps = false
  writeRestPose(texture, rows)
  return texture
}

export function writeRestPose(texture: DataTexture, shardCount: number): void {
  const data = texture.image.data as Float32Array
  for (let row = 0; row < shardCount; row++) {
    const base = row * 3 * 4
    // texel 0: pos.xyz = 0, scale = 1
    data[base + 0] = 0
    data[base + 1] = 0
    data[base + 2] = 0
    data[base + 3] = 1
    // texel 1: identity quaternion
    data[base + 4] = 0
    data[base + 5] = 0
    data[base + 6] = 0
    data[base + 7] = 1
    // texel 2: alpha = 1, settled = 1
    data[base + 8] = 1
    data[base + 9] = 1
    data[base + 10] = 0
    data[base + 11] = 0
  }
  texture.needsUpdate = true
}
