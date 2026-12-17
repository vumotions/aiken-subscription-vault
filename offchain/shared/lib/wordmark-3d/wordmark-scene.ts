import { ACESFilmicToneMapping, Group, Mesh, Scene, Vector3, WebGLRenderer } from "three"
import { REST_SEQUENCE_VALUES } from "./assemble-sequence"
import {
  setLayout as applyCameraLayout,
  createCameraRig,
  type StageLayout,
  updateAssembleFrustum,
} from "./camera"
import {
  EDGE_LOOP_MS,
  EDGE_UNIFORMS_INITIAL,
  EXTRUDE_DEPTH,
  LENS_RADIUS_FACTOR,
  LENS_RIM_FACTOR,
  PIXEL_RATIO_CAP,
  TILT_SCALE_ASSEMBLE,
  TONE_MAPPING_EXPOSURE,
} from "./constants"
import { bakeEnvironment } from "./environment"
import { applyIdlePose, type IdleWord } from "./idle-pose"
import { buildLetterFrames } from "./letter-frames"
import {
  createLights,
  disposeLights,
  updateKeyLight,
  updatePointLight,
  updateSweepLight,
} from "./lights"
import { createLensUniforms, createMaterials, disposeMaterials } from "./materials"
import { readPalette, type WordmarkPalette } from "./palette"
import { createPointerInput, type PointerInput } from "./pointer-input"
import { createPostPass } from "./post-pass"
import { attachShardMaterial } from "./shard-material-injection"
import { createShardTexture } from "./shard-texture"
import { buildSolidLetter } from "./solid-letter"

/**
 * Orchestrates the whole assemble scene: geometry, environment, materials,
 * lights, the post G-buffer pass, idle animation, and the pointer-driven
 * tilt/lens — everything the other modules in this directory build in
 * isolation, wired to one render loop. See those modules' own headers for
 * where a given number or formula comes from; this file is composition.
 */
export class WordmarkScene {
  private readonly renderer: WebGLRenderer
  private readonly palette: WordmarkPalette
  private readonly scene = new Scene()
  private readonly postScene = new Scene()
  private readonly camera = createCameraRig()
  private readonly pointer: PointerInput
  private readonly post: ReturnType<typeof createPostPass>
  private readonly lights: ReturnType<typeof createLights>
  private readonly materials: ReturnType<typeof createMaterials>
  private readonly word: IdleWord
  private readonly inkWidth: number
  private readonly pivotY: number
  private readonly startTime = performance.now()

  private readonly lens = createLensUniforms()
  private readonly edge = {
    uEdgePhase: { value: 0 },
    uEdgeAmount: { value: EDGE_UNIFORMS_INITIAL.uEdgeAmount },
    uEdgeTail: { value: EDGE_UNIFORMS_INITIAL.uEdgeTail },
    uEdgeHead: { value: EDGE_UNIFORMS_INITIAL.uEdgeHead },
    uPost: { value: 1 },
  }
  /** Section 11's foot-fade/clip box. The reference crops against a larger
   * enclosing panel this component has no equivalent of, so the box is kept
   * permanently out of the visible range — the formula stays live (and
   * still ready for a future footer-panel integration) without inventing a
   * crop line this layout has no counterpart for. */
  private readonly mask = {
    uMaskBox: { value: { x: 1e6, y: -1e6 } },
    uMaskAmount: { value: REST_SEQUENCE_VALUES.maskAmount },
    uClipY: { value: -1e6 },
  }

  private layout: StageLayout = { width: 1, height: 1, fontPx: 1, baselineY: 0 }
  /** Scratch vector for the ink-box projection below — avoids a per-frame allocation. */
  private readonly projectionScratch = new Vector3()
  private rafHandle: number | null = null
  private disposed = false

  constructor(canvas: HTMLCanvasElement, pointerHost: HTMLElement) {
    // The assemble variant opens its own WebGL2 context before handing it to
    // the renderer (section 3) — antialias off, the post pass needs a 1:1
    // nearest-sampled G-buffer.
    const gl2 = canvas.getContext("webgl2", {
      alpha: true,
      depth: true,
      stencil: true,
      antialias: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: false,
    })

    this.renderer = new WebGLRenderer({
      canvas,
      context: gl2 ?? undefined,
      alpha: true,
      antialias: false,
      powerPreference: "high-performance",
    })
    this.renderer.setClearColor(0, 0)
    this.renderer.toneMapping = ACESFilmicToneMapping
    this.renderer.toneMappingExposure = TONE_MAPPING_EXPOSURE
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PIXEL_RATIO_CAP))
    this.renderer.debug.checkShaderErrors = false

    const postCapable =
      this.renderer.capabilities.isWebGL2 && this.renderer.extensions.has("EXT_color_buffer_float")
    this.edge.uPost.value = postCapable ? 1 : 0

    this.palette = readPalette()
    this.scene.environment = bakeEnvironment(this.renderer, this.palette)
    this.lights = createLights(this.palette, this.scene)
    this.post = createPostPass(this.palette)
    this.postScene.add(this.post.triangle)
    this.pointer = createPointerInput(pointerHost)

    const logo = pointerHost.querySelector<SVGSVGElement>("svg.lx-wordmark")
    if (!logo) throw new Error("AWE logo is unavailable")
    const { frames, pivot, inkWidth } = buildLetterFrames(logo)
    this.inkWidth = inkWidth
    this.pivotY = pivot.y

    this.materials = createMaterials(this.palette)
    // One solid mesh per letter (section 2.3), not the fracture pipeline —
    // see fracture.ts's header for why. The shard material still reads a
    // `uShardTex` row per vertex; with one letter == one row, every vertex
    // of a letter shares the same identity pose and the letter renders as
    // the single solid it is.
    const solidGeometries = frames.map((frame, index) => buildSolidLetter(frame, index))
    const shardTexture = createShardTexture(frames.length)

    const halfDepth = EXTRUDE_DEPTH / 2
    const shardCtx = { halfDepth, shardTexture, lens: this.lens, edge: this.edge, mask: this.mask }
    attachShardMaterial(this.materials.bright[0], { ...shardCtx, isWall: false, tone: 1 })
    attachShardMaterial(this.materials.bright[1], { ...shardCtx, isWall: true, tone: 1 })
    attachShardMaterial(this.materials.dim[0], { ...shardCtx, isWall: false, tone: 0 })
    attachShardMaterial(this.materials.dim[1], { ...shardCtx, isWall: true, tone: 0 })

    const wordGroup = new Group()
    const letterGroups = frames.map((frame, index) => {
      const [cap, wall] = this.materials.bright
      const mesh = new Mesh(solidGeometries[index]!, [cap, wall])
      const group = new Group()
      group.add(mesh)
      wordGroup.add(group)
      return { group, home: { x: frame.home.x, y: frame.home.y }, index }
    })
    this.scene.add(wordGroup)
    this.word = { group: wordGroup, letterGroups }
  }

  setLayout(layout: StageLayout): void {
    this.layout = layout
    applyCameraLayout(this.camera, this.inkWidth, layout)
    this.renderer.setSize(layout.width, layout.height, false)
    const dpr = this.renderer.getPixelRatio()
    this.post.setSize(Math.round(layout.width * dpr), Math.round(layout.height * dpr))
    this.post.setPixelRatio(dpr)
  }

  start(): void {
    if (this.rafHandle !== null) return
    const tick = () => {
      if (this.disposed) return
      this.renderFrame()
      this.rafHandle = requestAnimationFrame(tick)
    }
    this.rafHandle = requestAnimationFrame(tick)
  }

  stop(): void {
    if (this.rafHandle !== null) cancelAnimationFrame(this.rafHandle)
    this.rafHandle = null
  }

  private renderFrame(): void {
    const elapsedMs = performance.now() - this.startTime
    const scale = this.layout.fontPx / 1000
    const dpr = this.renderer.getPixelRatio()

    const hover = this.pointer.hover.get()
    const rawPointerX = this.pointer.pointerX.get()
    const rawPointerY = this.pointer.pointerY.get()
    const tiltX = this.pointer.tiltX.get() * TILT_SCALE_ASSEMBLE
    const tiltY = this.pointer.tiltY.get() * TILT_SCALE_ASSEMBLE

    const { wordX, wordY, h } = applyIdlePose(
      this.word,
      { elapsedMs, hover, tiltX, tiltY, scale, fontPx: this.layout.fontPx },
      this.layout.height,
      this.layout.baselineY,
      this.pivotY
    )

    updatePointLight(
      this.lights.light,
      this.palette,
      h,
      hover,
      rawPointerX,
      rawPointerY,
      this.layout.width,
      this.layout.height,
      this.layout.fontPx
    )
    updateSweepLight(
      this.lights.sweepLight,
      this.palette,
      h,
      this.inkWidth,
      scale,
      this.layout.fontPx,
      wordY
    )
    updateKeyLight(
      this.lights.keyLight,
      this.palette,
      this.inkWidth,
      scale,
      this.layout.fontPx,
      REST_SEQUENCE_VALUES.keyLightWindow,
      0
    )

    updateAssembleFrustum(
      this.camera,
      { left: 0, top: 0, width: this.layout.width, height: this.layout.height },
      this.layout.width,
      this.layout.height,
      REST_SEQUENCE_VALUES.dolly,
      REST_SEQUENCE_VALUES.shakeAmp,
      elapsedMs / 1000,
      wordX,
      wordY
    )

    // Lens: translate the pointer's viewport coordinates into this canvas's
    // own device-pixel, GL-origin (bottom-left) space — see section 8.2.
    const rect = this.renderer.domElement.getBoundingClientRect()
    const lensLocalX = (this.pointer.lensX.get() - rect.left) * dpr
    const lensLocalYFromTop = (this.pointer.lensY.get() - rect.top) * dpr
    const lensLocalYGl = rect.height * dpr - lensLocalYFromTop
    const lensAmount = this.pointer.lensAmount.get()
    this.lens.uLens.value.set(
      lensLocalX,
      lensLocalYGl,
      LENS_RADIUS_FACTOR * lensAmount * this.layout.fontPx * dpr,
      LENS_RIM_FACTOR * this.layout.fontPx * dpr
    )
    this.lens.uLensTime.value = elapsedMs / 1000

    this.edge.uEdgePhase.value = (elapsedMs % EDGE_LOOP_MS) / EDGE_LOOP_MS

    // Project the SVG’s top and bottom into GL-origin device pixels.
    //
    // This projects through the actual camera instead of assuming "1 world
    // unit = 1 CSS px at z=0": that held for the plain symmetric frustum
    // camera.ts's setLayout() builds, but updateAssembleFrustum() replaces
    // it every frame with the reference's own off-centre construction,
    // which does not preserve that equivalence. The earlier CSS-unit
    // formula silently computed a cap/foot pair entirely outside the
    // render target's own pixel range — every sampled pixel read as "below
    // the glyph" (`down` saturated to 1), which is what was clamping the
    // fill to its dimmest floor regardless of where a pixel actually fell
    // on the letter.
    const baselineWorldY = wordY - this.pivotY * scale
    const wordWorldZ = this.word.group.position.z
    const capY = this.projectToDeviceY(wordX, baselineWorldY + this.layout.fontPx, wordWorldZ, dpr)
    const footY = this.projectToDeviceY(wordX, baselineWorldY, wordWorldZ, dpr)
    this.post.setInk(capY, footY)
    this.post.setMask(
      this.mask.uMaskBox.value.x,
      this.mask.uMaskBox.value.y,
      this.mask.uClipY.value
    )
    this.post.setFillIn(Math.max(0, REST_SEQUENCE_VALUES.fillGain))

    this.post.render(this.renderer, this.scene, this.camera.camera)
    this.renderer.setRenderTarget(null)
    this.renderer.clear()
    this.renderer.render(this.postScene, this.post.camera)
  }

  /** World-space point -> GL-origin (bottom-left) device pixel Y, via the
   * camera's own current (possibly off-centre) projection matrix. */
  private projectToDeviceY(worldX: number, worldY: number, worldZ: number, dpr: number): number {
    this.projectionScratch.set(worldX, worldY, worldZ).project(this.camera.camera)
    return ((this.projectionScratch.y + 1) / 2) * this.layout.height * dpr
  }

  dispose(): void {
    this.disposed = true
    this.stop()
    this.pointer.dispose()
    disposeLights(this.lights, this.scene)
    disposeMaterials(this.materials)
    this.post.dispose()
    this.scene.environment?.dispose()
    for (const letter of this.word.letterGroups) {
      const mesh = letter.group.children[0] as Mesh | undefined
      mesh?.geometry.dispose()
    }
    // No `forceContextLoss()`: in dev, React StrictMode runs this cleanup
    // and then immediately re-mounts on the *same* canvas element (not a
    // real unmount), and a force-lost context's `getContextAttributes()`
    // comes back `null` — the next `WordmarkScene` construction on that
    // canvas would crash reading `.alpha` off it. `renderer.dispose()`
    // already frees every GPU resource it allocated; the context itself is
    // reclaimed when the canvas element actually leaves the DOM for good.
    this.renderer.dispose()
  }
}
