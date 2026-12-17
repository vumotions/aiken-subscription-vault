import {
  BufferGeometry,
  type Camera,
  Color,
  Float32BufferAttribute,
  HalfFloatType,
  Mesh,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  RGBAFormat,
  type Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three"
import { POST_STYLE_DEFINE, POST_STYLE_LINE } from "./constants"
import type { WordmarkPalette } from "./palette"
import { POST_FRAGMENT, POST_VERTEX } from "./post-pass-shaders"

/** `d(cssColor)` (section 11) — the post pass treats its four palette
 * colours as flat paint, not light: it reads them back out to sRGB-gamma
 * numbers instead of the linear-space floats `THREE.Color` normally holds,
 * so they blend the same way they would as literal CSS colours. */
function toSrgbColor(color: Color): Color {
  const result = new Color()
  color.getRGB(result, SRGBColorSpace)
  return result
}

export interface PostPass {
  target: WebGLRenderTarget
  material: ShaderMaterial
  triangle: Mesh
  camera: OrthographicCamera
  setSize: (width: number, height: number) => void
  setPixelRatio: (dpr: number) => void
  setInk: (capY: number, footY: number) => void
  setMask: (boxTop: number, boxBottom: number, clipY: number) => void
  setFillIn: (value: number) => void
  render: (renderer: WebGLRenderer, scene: Scene, sceneCamera: Camera) => void
  dispose: () => void
}

/**
 * `class f` (section 11) — a hand-rolled single pass, no `EffectComposer`.
 * Style is pinned to `"line"` (`u.line = 1`) — the footer's own style; the
 * `"glass"` sheen branch (`STYLE == 2`) stays compiled out via the
 * `#if STYLE` defines, matching the reference.
 */
export function createPostPass(palette: WordmarkPalette): PostPass {
  const target = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    format: RGBAFormat,
    depthBuffer: true,
    stencilBuffer: false,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    generateMipmaps: false,
  })

  const style = POST_STYLE_LINE
  const uniforms = {
    uScene: { value: target.texture },
    uRes: { value: new Vector2(1, 1) },
    uPr: { value: 1 },
    uInk: { value: new Vector2(1, 0) },
    uTop: { value: toSrgbColor(palette.cream) },
    uFoot: { value: toSrgbColor(palette.blue) },
    uLine: { value: toSrgbColor(palette.line) },
    uGlow: { value: toSrgbColor(palette.glow) },
    uMaskBox: { value: new Vector2(1, 0) },
    uMaskAmount: { value: 0 },
    uClipY: { value: 0 },
    uFillGain: { value: style.fill },
    uEdge: { value: style.edge },
    uInnerEdge: { value: style.innerEdge },
    uSheen: { value: style.sheen },
    uFillIn: { value: 1 },
  }
  const material = new ShaderMaterial({
    vertexShader: POST_VERTEX,
    fragmentShader: POST_FRAGMENT,
    defines: { STYLE: POST_STYLE_DEFINE.line },
    uniforms,
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
  })

  // A full-screen TRIANGLE, not a quad — section 11, verbatim.
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const triangle = new Mesh(geometry, material)
  triangle.frustumCulled = false

  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)

  return {
    target,
    material,
    triangle,
    camera,
    setSize(width, height) {
      target.setSize(width, height)
      uniforms.uRes.value.set(width, height)
    },
    setPixelRatio(dpr) {
      uniforms.uPr.value = dpr
    },
    setInk(capY, footY) {
      uniforms.uInk.value.set(capY, footY)
    },
    setMask(boxTop, boxBottom, clipY) {
      uniforms.uMaskBox.value.set(boxTop, boxBottom)
      uniforms.uClipY.value = clipY
    },
    setFillIn(value) {
      uniforms.uFillIn.value = value
    },
    render(renderer, scene, sceneCamera) {
      const prevTarget = renderer.getRenderTarget()
      renderer.setRenderTarget(target)
      renderer.clear()
      renderer.render(scene, sceneCamera)
      renderer.setRenderTarget(prevTarget)
    },
    dispose() {
      target.dispose()
      geometry.dispose()
      material.dispose()
    },
  }
}
