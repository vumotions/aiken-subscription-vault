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
            baseFrequency="0.0055 0.009"
            numOctaves="4"
            seed="11"
            stitchTiles="stitch"
            result="noise"
          />
          {/* RGB -> white; alpha = 2.1*(luma) - 0.86 so only the bright noise
              peaks survive as luminous white billows and the rest falls to
              transparent (bright smoke on black, not a flat grey wash). */}
          <feColorMatrix
            in="noise"
            type="matrix"
            values="0 0 0 0 1
                    0 0 0 0 1
                    0 0 0 0 1
                    2.1 2.1 2.1 0 -0.86"
          />
        </filter>
      </defs>
      <rect width="1200" height="760" filter="url(#vault-smoke)" />
    </svg>
  );
}
