import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { AssetManifestEntry } from '../assets/assetManifest'
import { PLAZA_PALETTE } from './plazaPalette'

/**
 * Central Plaza shopfront accents (graphics sprint, issue #71). Purely visual and kept OUT of
 * `BUILDINGS`, so ids, footprints, doors, colliders, occlusion, routing and the placement
 * contracts that digest that table are untouched.
 *
 * The Mini Mart and the Book Nook draw the one approved shop body, whose single baked atlas holds
 * walls, glass, roof and trim together — it cannot be tinted selectively. So the body keeps its own
 * colours, and each placement adds one modest accent in the shop's identity colour: the awning
 * fabric (slope and valance) with a cream sign board on it. Glass, roof, trim and walls keep the
 * body's own colours. Every other reuse of the shop body is unaffected. (Issue #73 gave the Corner
 * Café its own authored body — see CornerCafe.tsx — so it no longer carries this accent.)
 */
const SHOPFRONT_ACCENTS: Readonly<Record<string, { color: string; name: string }>> = {
  building_shop_01: { color: PLAZA_PALETTE.ochre, name: 'MINI MART' },
  building_shop_02: { color: PLAZA_PALETTE.sage, name: 'BOOK NOOK' },
}

// Model-local placement on the shop body (`arch_shop_01.glb`, before the manifest scale),
// measured from its vertex data. The awning spans x −0.78…2.15: its sloped fabric runs from the
// front edge (z 2.02, y 2.30) back to the wall (z ≈ 1.45, y ≈ 2.64), about 31°, and a flat valance
// hangs from that edge down to y 2.0. The camera sees mostly the slope, which also carries the
// body's blank sign panel (centred near x 0.2), so the accent covers the slope and the valance and
// a cream board takes the place of that panel. Each piece sits 1–2 cm proud of the surface.
const AWNING_X = 0.685
const AWNING_W = 2.95
const SLOPE_TILT = Math.atan2(2.64 - 2.3, 2.02 - 1.45)
const SLOPE_LEN = Math.hypot(2.64 - 2.3, 2.02 - 1.45)
const SLOPE = { y: 2.47 + 0.02, z: 1.735 + 0.012 }
const VALANCE = { y: 2.15, z: 2.035, h: 0.3, d: 0.03 }
const SIGN = { x: 0.2, w: 1.64, len: 0.41, lift: 0.032 }

/** Decorative lettering on physical shop signs; gameplay labels remain separate. */
export function shopSignMaterial(name: string, accent: string) {
  let map: THREE.CanvasTexture | undefined
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 64
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.fillStyle = PLAZA_PALETTE.cream
      ctx.fillRect(0, 0, 256, 64)
      ctx.strokeStyle = accent
      ctx.lineWidth = 3
      ctx.strokeRect(6, 5, 244, 54)
      ctx.fillStyle = PLAZA_PALETTE.ink
      ctx.font = 'bold 34px Georgia, serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(name, 128, 34, 225)
      map = new THREE.CanvasTexture(canvas)
      map.colorSpace = THREE.SRGBColorSpace
      map.anisotropy = 4
    }
  }
  return new THREE.MeshStandardMaterial({ color: map ? '#ffffff' : PLAZA_PALETTE.cream, map, roughness: 0.88 })
}

const fabric = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.89 })
const signFace = new THREE.PlaneGeometry(SIGN.w, SIGN.len)
const accents = new Map<string, { awning: THREE.BufferGeometry; sign: THREE.MeshStandardMaterial }>()

function getAccent(id: string) {
  const cached = accents.get(id)
  if (cached) return cached
  const spec = SHOPFRONT_ACCENTS[id]
  if (!spec) return null
  const strips: THREE.BufferGeometry[] = []
  const w = AWNING_W / 8
  for (let i = 0; i < 8; i++) {
    const x = AWNING_X - AWNING_W / 2 + (i + 0.5) * w
    const color = new THREE.Color(i % 2 ? PLAZA_PALETTE.cream : spec.color)
    const pieces = [
      new THREE.BoxGeometry(w, 0.025, SLOPE_LEN + 0.04).rotateX(SLOPE_TILT).translate(x, SLOPE.y, SLOPE.z),
      new THREE.BoxGeometry(w, VALANCE.h, VALANCE.d).translate(x, VALANCE.y, VALANCE.z),
    ]
    for (const piece of pieces) {
      const colors = new Float32Array(piece.attributes.position.count * 3)
      for (let j = 0; j < colors.length; j += 3) color.toArray(colors, j)
      piece.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      strips.push(piece)
    }
  }
  const awning = mergeGeometries(strips)!
  for (const strip of strips) strip.dispose()
  const accent = { awning, sign: shopSignMaterial(spec.name, spec.color) }
  accents.set(id, accent)
  return accent
}

/** The accent for one placement, in the body's own transform (manifest scale/rotation/offset). */
export function ShopfrontAccent({ buildingId, entry }: { buildingId: string; entry: AssetManifestEntry }) {
  const accent = getAccent(buildingId)
  if (!accent) return null
  return (
    <group position={entry.positionOffset} rotation={entry.rotation} scale={entry.scale} name="shopfront-accent" dispose={null}>
      <mesh geometry={accent.awning} material={fabric} castShadow />
      <mesh
        geometry={signFace}
        material={accent.sign}
        position={[SIGN.x, SLOPE.y + SIGN.lift * Math.cos(SLOPE_TILT), SLOPE.z + SIGN.lift * Math.sin(SLOPE_TILT)]}
        rotation-x={SLOPE_TILT - Math.PI / 2}
      />
    </group>
  )
}
