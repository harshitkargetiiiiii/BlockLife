import * as THREE from 'three'
import { createRng, hashString } from '../../traffic/routing/routeRng'

/** One authored treatment on the existing plaza plane: no extra surfaces, physics or draw calls. */
export const PLAZA_SIZE = 42
export const PLAZA_STONE = '#d2bfa2'

const PX = 1024
type Bounds = readonly [minX: number, minZ: number, maxX: number, maxZ: number]
const STONE = ['#d6c2a6', '#dcc9ad', '#cfbb9f', '#d8c3a7', '#d2bea1']
const COURT = ['#e2cfad', '#dac6a5', '#dfcbab', '#d7c3a1']
const BRICK = ['#aa765b', '#a16f56', '#b17f63', '#ac775d']
const TERRACE = ['#c5a17e', '#bf9976', '#c8a784', '#c29d7a']

function rect(ctx: CanvasRenderingContext2D, [x0, z0, x1, z1]: Bounds) {
  ctx.rect(x0, z0, x1 - x0, z1 - z0)
}

/** The strokes are stone joints and inlays, not highlights baked under a fixed sun. */
function lay(
  ctx: CanvasRenderingContext2D,
  bounds: Bounds,
  width: number,
  depth: number,
  shades: readonly string[],
  joint: string,
  key: string,
) {
  const [x0, z0, x1, z1] = bounds
  const rng = createRng(hashString(`central_plaza:${key}`))
  const gap = 0.032
  ctx.save()
  ctx.beginPath()
  rect(ctx, bounds)
  ctx.clip()
  ctx.fillStyle = joint
  ctx.fillRect(x0, z0, x1 - x0, z1 - z0)
  for (let row = 0; z0 + row * depth < z1; row++) {
    const start = x0 - (row % 2) * width / 2
    for (let x = start; x < x1; x += width) {
      ctx.fillStyle = shades[Math.floor(rng() * shades.length)]
      ctx.fillRect(x + gap / 2, z0 + row * depth + gap / 2, width - gap, depth - gap)
    }
  }
  ctx.restore()
}

function inset([x0, z0, x1, z1]: Bounds, m: number): Bounds {
  return [x0 + m, z0 + m, x1 - m, z1 - m]
}

function keyline(ctx: CanvasRenderingContext2D, bounds: Bounds, color: string, width: number) {
  ctx.beginPath()
  rect(ctx, bounds)
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}

let cached: THREE.CanvasTexture | null | undefined

/**
 * The shared plaza paving texture, built once per session. Returns null where no DOM canvas
 * exists (node unit tests), so callers keep the flat colour there.
 */
export function getPlazaPavingTexture(): THREE.CanvasTexture | null {
  if (cached !== undefined) return cached
  if (typeof document === 'undefined') return (cached = null)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = PX
  const ctx = canvas.getContext('2d')
  if (!ctx) return (cached = null)
  // The top-left of the map is world (−21, −21) on Ground's rotated plane.
  const m = PX / PLAZA_SIZE
  ctx.setTransform(m, 0, 0, m, PX / 2, PX / 2)
  const all: Bounds = [-21, -21, 21, 21]
  lay(ctx, all, 1.2, 0.6, STONE, '#b59f82', 'stone')
  keyline(ctx, inset(all, 0.35), '#ab9275', 0.22)

  // A lighter civic court with a thin fired-clay edge. This is a flush material change,
  // not a step or an obstacle. The existing truck, benches and paths stay in place.
  const court: Bounds = [-10.5, -10.6, 11.1, 8.6]
  lay(ctx, court, 0.8, 0.36, BRICK, '#90654f', 'court-border')
  lay(ctx, inset(court, 0.58), 1.2, 0.8, COURT, '#c0aa89', 'court')
  keyline(ctx, inset(court, 0.53), '#eed9b3', 0.075)

  // The existing shop entrances face south. The clay side of the walkway stays at
  // their threshold; a pale string course marks the edge toward the open square.
  const walk: Bounds = [-9.3, -14.7, 7.9, -11.35]
  lay(ctx, walk, 0.78, 0.48, TERRACE, '#a98563', 'shop-walk')
  keyline(ctx, inset(walk, 0.2), '#e4c69a', 0.105)

  // The café's existing slate slab apron sits above this surround with a real
  // gap to the court edge. Its geometry and clickable door stay as authored.
  const cafe: Bounds = [-14.58, -7.18, -10.83, 1.18]
  lay(ctx, cafe, 0.6, 0.25, BRICK, '#966d53', 'cafe-edge')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return (cached = texture)
}
