import type { StageLayout } from "./camera"

export function measureStage(host: HTMLElement): StageLayout | null {
  const logo = host.querySelector<SVGSVGElement>("svg.lx-wordmark")
  const width = host.clientWidth
  const height = host.clientHeight
  if (!logo || !width || !height) return null

  const logoRect = logo.getBoundingClientRect()
  return {
    width,
    height,
    fontPx: logoRect.height,
    baselineY: logoRect.bottom - host.getBoundingClientRect().top,
  }
}
