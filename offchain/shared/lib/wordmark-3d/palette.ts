import { Color } from "three"
import { PALETTE_CSS_VARS } from "./constants"

export interface WordmarkPalette {
  chrome: Color
  silver: Color
  cream: Color
  blue: Color
  void: Color
  platinum: Color
  champagne: Color
  whitegold: Color
  line: Color
  glow: Color
}

/**
 * Fallbacks for every `--wordmark-3d-*` custom property, in case the host
 * stylesheet hasn't declared them yet. Values are the reference's own
 * *resolved* colours (section 5.4) — `--wordmark-3d-chrome`/`--wordmark-3d-line`/
 * `--wordmark-3d-glow` resolve through `var(--accent-1)` on their site, and
 * `--wordmark-3d-void` through `var(--surface-1)`; those tokens don't exist in
 * this codebase, so the literal resolved hex is the correct fallback rather
 * than a guess at an equivalent local token.
 */
const FALLBACK: Record<keyof typeof PALETTE_CSS_VARS, string> = {
  chrome: "#e8eaef",
  silver: "#bcc0ca",
  cream: "#feeae1",
  blue: "#c0cef2",
  void: "#0d0d0d",
  platinum: "#e6e8ee",
  champagne: "#e6cfa6",
  whitegold: "#efe9df",
  line: "#e8eaef",
  glow: "#e8eaef",
}

function readVar(root: CSSStyleDeclaration, key: keyof typeof PALETTE_CSS_VARS): Color {
  const raw = root.getPropertyValue(PALETTE_CSS_VARS[key]).trim()
  return new Color().setStyle(raw || FALLBACK[key])
}

/** `readPalette()`, section 5.4 — reads the ten `--wordmark-3d-*` custom
 * properties off `:root` into real THREE.Color objects. */
export function readPalette(): WordmarkPalette {
  const root = getComputedStyle(document.documentElement)
  return {
    chrome: readVar(root, "chrome"),
    silver: readVar(root, "silver"),
    cream: readVar(root, "cream"),
    blue: readVar(root, "blue"),
    void: readVar(root, "void"),
    platinum: readVar(root, "platinum"),
    champagne: readVar(root, "champagne"),
    whitegold: readVar(root, "whitegold"),
    line: readVar(root, "line"),
    glow: readVar(root, "glow"),
  }
}
