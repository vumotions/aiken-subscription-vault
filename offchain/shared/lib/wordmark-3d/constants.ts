/**
 * Every numeric constant this port uses, transcribed verbatim from
 * plans/reports/wordmark-shader-261209-source-extract.md section 13 (the
 * "every numeric constant, in one table" table) and the sections it links
 * back to. Nothing here is eyeballed — where a value had to be recomputed
 * for AWE’s logo, the geometry is measured in `letter-frames.ts`.
 *
 * Only the `platinum` LOOKS entry and the `strips` studio are kept: that is
 * the look the reference's own footer runs (`MATERIAL_VARIANT === "platinum"`,
 * section 6.1), and the brief asks for the assemble + "line" post variant the
 * footer actually ships, not the unused liquid/champagne/whitegold presets.
 */

// -- Extrude (section 2.2) --------------------------------------------------
export const BEVEL = { thickness: 26, size: 16, segments: 6 } as const
export const EXTRUDE_DEPTH = 150
export const CURVE_SEGMENTS = 10
/** `75 + BEVEL.thickness` — glint Z extent and fracture depth half-extent. */
export const HALF_THICKNESS = 75 + BEVEL.thickness
/** 60°, three.js `toCreasedNormals`'s crease angle for the extruded letters. */
export const CREASE_ANGLE = Math.PI / 3

// -- Renderer / tone mapping (section 3) ------------------------------------
export const PIXEL_RATIO_CAP = 1.5
export const TONE_MAPPING_EXPOSURE = 0.9 // platinum

// -- The `platinum` LOOKS entry (section 6.1), verbatim ---------------------
export const LOOK = {
  tint: "platinum",
  sideTint: "platinum",
  dimFactor: 0.24,
  roughness: [0.05, 0.1] as const,
  clearcoat: 0.2,
  clearcoatRoughness: 0.04,
  iridescence: { base: 0, hover: 0, dimBase: 0, dimHover: 0 },
  env: [1.15, 1, 1, 0.9] as const,
  hoverEnv: 0.2,
  studio: "strips" as const,
  exposure: TONE_MAPPING_EXPOSURE,
  pointer: { base: 0.25, hover: 1.1 },
  sweep: { intensity: 9, width: 0.06, height: 2.6 },
}
export const IRIDESCENCE_IOR = 1.5
export const IRIDESCENCE_THICKNESS_RANGE: [number, number] = [120, 460]

// -- Environment bake (section 5) -------------------------------------------
/** PMREM blur sigma for the `strips` studio. `lobes` (liquid) uses 0.03 — unused here. */
export const PMREM_SIGMA_STRIPS = 0.004
/** `uVoid` is scaled by this before entering either studio shader. */
export const VOID_INTENSITY = 1.4

// -- Idle animation (section 9) ----------------------------------------------
export const IDLE_CYCLE_MS = 9000
/** Per-letter idle phase step, radians — `sin(2h - 0.55*i)`. */
export const LETTER_PHASE_STEP = 0.55

// -- Pointer tilt spring (section 8.5), react-spring -> motion -------------
// tension -> stiffness, friction -> damping, their mass carries over as-is.
export const TILT_SPRING = { stiffness: 120, damping: 26, mass: 1.4 }
/** Assemble variant scales the raw tilt by this before it reaches the scene. */
export const TILT_SCALE_ASSEMBLE = 0.4

// -- Lens springs (section 8.4) ---------------------------------------------
export const LENS_AMOUNT_SPRING = { stiffness: 170, damping: 24, mass: 1 }
export const LENS_POSITION_SPRING = { stiffness: 420, damping: 34, mass: 1 }
/** Radius = this * hover * fontPx * dpr. */
export const LENS_RADIUS_FACTOR = 0.46
/** Rim width = this * fontPx * dpr. */
export const LENS_RIM_FACTOR = 0.06

// -- Lights (section 7) -------------------------------------------------------
export const KEY_LIGHT_PEAK_INTENSITY = 16

// -- Fracture (section 2.4), verbatim constants table -----------------------
export const FRACTURE = {
  shardSeed: 0x9e3779b9,
  attrSeed: 24301,
  resampleStep: 17,
  insetDistance: 16,
  minPointEdgeDistance: 9.6,
  minPointPointDistance: 5.95,
  gridPitch: 15.64,
  gridOriginOffset: 7.82,
  gridJitter: 9.384 / 2,
  gridEdgeClearance: 27.2,
  targetAreaPerShard: 6084,
  wallNormalBlendCutoff: Math.cos((40 * Math.PI) / 180),
  depthSplitProbability: 0.75,
  seamGlintProbability: 0.34,
} as const

// -- Assemble sequence (section 10), verbatim --------------------------------
export const SEQUENCE_DURATION_S = 2.6
/** The reference never reaches anything but this settled pose (see the
 * source extract's "NOT FOUND IN SOURCE" #3) — ship the same default. */
export const SEQUENCE_REST_T = 2.6
export const SNAP_TIME_S = 1.22
export const SNAP_SPRING_OMEGA = 2 * Math.PI * 4.6
export const SNAP_SPRING_ZETA = 0.5

// -- Post pass (section 11) --------------------------------------------------
export const POST_STYLE_LINE = { fill: 1.5, edge: 0.85, innerEdge: 0.5, sheen: 0 }
export const POST_STYLE_DEFINE = { line: 1, glass: 2 } as const

// -- Edge pulse (section 11.3) -----------------------------------------------
export const EDGE_UNIFORMS_INITIAL = { uEdgeAmount: 9, uEdgeTail: 0.1, uEdgeHead: 0.02 }
export const EDGE_LOOP_MS = 4200

// -- Glints (section 11.4) ----------------------------------------------------
export const GLINT_LIFE_S = 0.6
export const GLINT_BIRTH_JITTER = 0.05
export const GLINT_SIZE_BASE = 0.12
export const GLINT_SIZE_JITTER = 0.22

// -- Palette (section 5.4) — CSS custom property names -----------------------
export const PALETTE_CSS_VARS = {
  chrome: "--wordmark-3d-chrome",
  silver: "--wordmark-3d-silver",
  cream: "--wordmark-3d-cream",
  blue: "--wordmark-3d-blue",
  void: "--wordmark-3d-void",
  platinum: "--wordmark-3d-platinum",
  champagne: "--wordmark-3d-champagne",
  whitegold: "--wordmark-3d-whitegold",
  line: "--wordmark-3d-line",
  glow: "--wordmark-3d-glow",
} as const
