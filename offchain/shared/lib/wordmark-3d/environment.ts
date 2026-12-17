import {
  BackSide,
  Mesh,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
  type WebGLRenderer,
} from "three"
import { PMREM_SIGMA_STRIPS, VOID_INTENSITY } from "./constants"
import type { WordmarkPalette } from "./palette"

// Section 5.1 — shared env vertex shader, verbatim.
const ENV_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

// Section 5.3 — `studio: "strips"` fragment shader, used by LOOKS.platinum. Verbatim.
const STRIPS_FRAGMENT = /* glsl */ `
  uniform vec3 uVoid;
  uniform vec3 uCream;
  uniform vec3 uBlue;
  varying vec3 vDir;
  float box(float az, float el, float azC, float azW, float elC, float elW, float soft) {
    float a = 1.0 - smoothstep(azW, azW + soft, abs(az - azC));
    float e = 1.0 - smoothstep(elW, elW + soft, abs(el - elC));
    return a * e;
  }
  void main() {
    vec3 d = normalize(vDir);
    float az = atan(d.x, d.z);
    float el = asin(clamp(d.y, -1.0, 1.0));
    vec3 white = vec3(1.0);
    vec3 warm = mix(white, uCream, 0.35);
    vec3 cool = mix(white, uBlue, 0.35);
    vec3 c = uVoid * 0.12;
    c += mix(warm, cool, smoothstep(-0.4, 0.4, az)) * (0.07 + 0.16 * smoothstep(-0.25, 0.3, el))
      * box(az, el, 0.0, 0.42, 0.05, 0.4, 0.2);
    c += warm * 8.0 * box(az, el, -0.17, 0.014, 0.0, 0.8, 0.004);
    c += cool * 5.5 * box(az, el, 0.2, 0.009, 0.0, 0.8, 0.003);
    c += white * 2.5 * box(az, el, 0.04, 0.004, 0.0, 0.8, 0.002);
    c += warm * 1.7 * box(az, el, -1.45, 0.35, 0.15, 0.6, 0.12);
    c += cool * 1.4 * box(az, el, 1.45, 0.3, 0.1, 0.55, 0.12);
    c += white * 2.2 * box(az, el, 0.0, 1.6, 1.15, 0.12, 0.08);
    c += mix(uCream, uBlue, 0.5) * 0.02 * exp(-pow(d.y * 5.0, 2.0));
    gl_FragColor = vec4(c, 1.0);
  }
`

/** `studioRoom()` (section 5) — a BackSide-shaded sphere standing in for an
 * HDR studio. `sigma` is the PMREM blur passed to `fromScene`: 0.004 for the
 * `strips` studio (the only one this port ships — see constants.ts). */
function buildStudioSphere(palette: WordmarkPalette): { sphere: Mesh; sigma: number } {
  const material = new ShaderMaterial({
    side: BackSide,
    vertexShader: ENV_VERTEX,
    fragmentShader: STRIPS_FRAGMENT,
    uniforms: {
      uVoid: { value: palette.void.clone().multiplyScalar(VOID_INTENSITY) },
      uCream: { value: palette.cream },
      uBlue: { value: palette.blue },
    },
  })
  const sphere = new Mesh(new SphereGeometry(10, 48, 24), material)
  return { sphere, sigma: PMREM_SIGMA_STRIPS }
}

/** `bakeEnvironment()` (section 5) — renders the studio sphere through
 * PMREMGenerator once and returns the resulting cube-map texture. The
 * generator, the throwaway scene, and the sphere's material/geometry are all
 * disposed before returning — only the baked texture survives. */
export function bakeEnvironment(renderer: WebGLRenderer, palette: WordmarkPalette): Texture {
  const { sphere, sigma } = buildStudioSphere(palette)
  const scene = new Scene()
  scene.add(sphere)

  const pmrem = new PMREMGenerator(renderer)
  const renderTarget = pmrem.fromScene(scene, sigma)
  const texture = renderTarget.texture

  pmrem.dispose()
  sphere.geometry.dispose()
  ;(sphere.material as ShaderMaterial).dispose()

  return texture
}
