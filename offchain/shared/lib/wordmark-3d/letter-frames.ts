import { Box2, type Shape, Vector2 } from "three"
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js"

export interface LetterFrame {
  ch: string
  shape: Shape
  center: Vector2
  home: Vector2
}

const svgLoader = new SVGLoader()

/** Reuse the rendered brand path and normalize its height to 1000 model units. */
export function buildLetterFrames(logo: SVGSVGElement): {
  frames: LetterFrame[]
  pivot: Vector2
  inkWidth: number
} {
  const { height } = logo.viewBox.baseVal
  const path = logo.querySelector("path")
  if (!path || !height) throw new Error("AWE logo geometry is unavailable")

  const scale = 1000 / height
  const parsed = svgLoader.parse(
    `<svg xmlns="http://www.w3.org/2000/svg"><g transform="translate(0 1000) scale(${scale} ${-scale})">${path.outerHTML}</g></svg>`
  )
  const shapes = parsed.paths.flatMap((entry) => SVGLoader.createShapes(entry))
  if (shapes.length === 0) throw new Error("AWE logo has no closed outlines")

  const bounds = new Box2()
  const parts = shapes.map((shape) => {
    const box = new Box2().setFromPoints(shape.getPoints(24))
    bounds.union(box)
    return { shape, center: box.getCenter(new Vector2()) }
  })
  const pivot = bounds.getCenter(new Vector2())

  return {
    frames: parts.map(({ shape, center }) => ({
      ch: "AWE",
      shape,
      center,
      home: center.clone().sub(pivot),
    })),
    pivot,
    inkWidth: bounds.getSize(new Vector2()).x,
  }
}
