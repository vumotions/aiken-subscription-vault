/** Procedural smoke for the hero — getlayers' cinematic cloud is real texture,
 *  not a radial gradient. feTurbulence (fractal noise) gives billowing clouds;
 *  feColorMatrix forces them white and boosts contrast so brights read as lit
 *  smoke and darks fall away. CSS drifts the whole field (see vault.css). */
export function VaultSmoke() {
  return (
    <svg
      className="vault-hero__smoke"
      aria-hidden
      preserveAspectRatio="xMidYMid slice"
      viewBox="0 0 1200 760"
    >
      <defs>
        <filter id="vault-smoke" x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.009 0.013"
            numOctaves="5"
            seed="11"
            stitchTiles="stitch"
            result="noise"
          />
          {/* RGB -> white; alpha = 1.25*(luma) - 0.52 for punchy billows. */}
          <feColorMatrix
            in="noise"
            type="matrix"
            values="0 0 0 0 1
                    0 0 0 0 1
                    0 0 0 0 1
                    1.25 1.25 1.25 0 -0.52"
          />
        </filter>
      </defs>
      <rect width="1200" height="760" filter="url(#vault-smoke)" />
    </svg>
  );
}
