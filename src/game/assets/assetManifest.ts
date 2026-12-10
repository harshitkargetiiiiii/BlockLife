/**
 * Asset manifest: the single source of truth mapping stable semantic asset
 * ids to (optional) GLB files under public/.
 *
 * The game never requires these files to exist. A GLB is only fetched when
 * BOTH `glbPath` is set AND `enabled` is true; in every other case — and
 * whenever a load fails — the procedural fallback renders instead.
 *
 * Workflow for adding a real asset (see README "Adding GLB assets"):
 *   1. Drop the file at the path in `glbPath` (or add a new entry).
 *   2. Record it in public/assets/ASSET_CREDITS.md (intake checklist).
 *   3. Fill `attribution` / `license` here.
 *   4. Flip `enabled` to true.
 */
import type { MaterialSlotMap, MaterialVariant } from './assetVariants'

export type AssetCategory = 'city' | 'vehicles' | 'characters' | 'props'

/** Per-category browser budgets (issue #21 §11/§12) the asset-report gate enforces. */
export interface AssetBudget {
  /** Max triangles for this asset (over → fails the report/perf gate). */
  maxTriangles?: number
  /** Max texture dimension in px (default policy 1024). */
  maxTexture?: number
}

export interface AssetManifestEntry {
  /** Stable semantic id — matches layout data and collider definitions. */
  id: string
  /** Human-readable name for docs and tooling. */
  label: string
  category: AssetCategory
  /** Path under public/, e.g. 'assets/models/city/gym.glb'. Null = no file planned yet. */
  glbPath: string | null
  /** Name of the procedural component that renders when the GLB is absent. */
  fallbackKey: string
  /** Applied to the loaded GLB scene so models can be authored at any size. */
  scale: [number, number, number]
  /** Radians, applied to the loaded GLB scene. */
  rotation: [number, number, number]
  /** Local offset of the GLB scene inside its landmark group. */
  positionOffset: [number, number, number]
  /** Creator / attribution line. Fill in when the real asset lands. */
  attribution: string | null
  /** License identifier, e.g. 'CC0-1.0'. Fill in when the real asset lands. */
  license: string | null
  /** Master switch: false keeps the procedural fallback even if a file exists. */
  enabled: boolean
  /**
   * Height (world units) at which the floating sign should hover when this
   * GLB is active — real models are often taller than the primitive whose
   * height normally drives the label. Optional; fallback height is used
   * whenever the GLB isn't rendering.
   */
  labelHeight?: number
  /**
   * Per-asset visibility/occlusion overrides (Building Occlusion v1). Only
   * add when an asset genuinely needs it — defaults come from occluderData.
   */
  occlusion?: {
    enabled?: boolean
    mode?: 'wholeObject' | 'facadeOnly'
    minimumOpacity?: number
    excludeMaterialNames?: string[]
  }
  /**
   * Recolorable material slots (issue #21 §3): semantic slot → GLB material
   * names. Consumed by the variant system so one file backs many colors without
   * duplicating geometry (vehicle paint/wheel; buildings could expose facade/trim).
   */
  materialSlots?: MaterialSlotMap
  /** Named color/material presets over the declared slots (e.g. paint palette). */
  variants?: Record<string, MaterialVariant>
  /** Triangle/texture budget the asset-report gate enforces (§12). */
  budget?: AssetBudget
  /** Optional visual bounds (world units) for tooling/labels; render reads the GLB. */
  bounds?: { width: number; height: number; depth: number }
  /**
   * Derived paint segmentation for a BAKED-ATLAS body (issue #50).
   *
   * Wave 1's bodies carry panels, glass, lamps, tyres and trim in ONE texture, so `materialSlots`
   * cannot express "recolor the paint" — declaring a slot there recolors the whole car, which is
   * why the sports entry below declares an explicitly EMPTY slot map. This field is the answer that
   * does work: the intake pipeline derives, offline and deterministically, a paint CONTRIBUTION MAP
   * over that same atlas plus a split of the single mesh into a body and four wheel pivots
   * (`scripts/asset-intake/segmentation.mjs`). The renderer subtracts the authored paint's own
   * contribution from the sample and adds the chosen colour at the same brightness, which is exact
   * at a filtered boundary as well as inside a panel — see `src/game/assets/maskedPaint.ts` for the
   * two simpler encodings that were tried first and measurably failed.
   *
   * Presentation only. No gameplay, physics, footprint, ownership, save or customization VALUE
   * changes with it; it decides what the same stored paint and wheel selection LOOK like.
   */
  paintMask?: {
    /**
     * Path under public/ of the derived PAINT CONTRIBUTION MAP, next to the body it belongs to:
     * the authored paint's own colour where a texel is painted panel, zero elsewhere.
     */
    path: string
    /** Material whose masked texels take the vehicle's paint colour. */
    bodyMaterial: string
    /** Material whose masked texels take the wheel style's hub colour. */
    wheelMaterial: string
    /**
     * The authored paint colour the mask was measured against — the shading reference, so a
     * recolored panel keeps the atlas's own creases and ambient darkening instead of going flat.
     */
    referenceColor: string
    /**
     * The wheel pivot nodes the split produced, with each wheel's rolling radius (its centre
     * height, because the wheel touches the ground in local space). A wheel style's `radiusScale`
     * scales the node in its radial plane and lifts it by `radius * (scale - 1)` so the contact
     * patch stays on the road.
     */
    wheelNodes: readonly { name: string; radius: number }[]
    /**
     * The largest radial scale this body's AUTHORED wheel arches actually clear.
     *
     * A wheel style is a gameplay value shared by every class; the arch it has to fit inside is
     * this model's own geometry. Measured by triangle/triangle intersection against the body at
     * this body's real transform, not inferred from ground contact — a wheel can sit perfectly on
     * the road and still be driven through the wing above it.
     *
     * `wheelNodeTransform` clamps to this. That is a REDUCTION of the advertised style, recorded
     * rather than hidden: see docs/VEHICLE_PAINT_SEGMENTATION.md for what it means for
     * `wheels_offroad` on this class, and the clearance test that keeps it honest.
     */
    maxWheelRadiusScale: number
  }
  /**
   * Top of the rendered GLB body, in world units above this landmark's own origin — i.e. the
   * measured model bounds put through `rotation` → `scale` → `positionOffset` (issue #46 §3).
   *
   * NOT the same number as `bounds.height`: `bounds` is a SIZE, and a body whose pivot sits at
   * its centre (or that is lifted by a `positionOffset`) reaches a different height than its
   * size suggests. Occlusion needs the height, not the size.
   *
   * Why the manifest carries it at all: `getBuildingOccluderDescriptor` used to derive an
   * occluder's vertical extent from the authored `def.size` alone, so a projected body taller
   * than its box carried mass detection could not see — the sight line passed over the
   * descriptor's roof while the real facade stood in front of it, and the player sat hidden
   * behind an opaque wall with no fade. The runtime cannot measure a GLB synchronously, so the
   * measurement is declared here and RECOMPUTED from the shipped bytes by
   * `cameraClearance.test.ts`, which fails if the declaration drifts from the file.
   *
   * Required on every enabled `city` entry (the placements that can be occluders).
   */
  renderedTopY?: number
  /**
   * Where the occupant indicators sit on THIS body (issue #40), in WORLD metres relative to the
   * vehicle's ground origin: x = lateral (+ right), y = up from the ground, z = longitudinal
   * (+z is the nose). Only consulted when the GLB body is the thing rendering — the procedural
   * fallback keeps CarMesh's own seat, so nothing changes when a model is missing.
   *
   * A GLB body is scaled to its own class footprint, so the single CarMesh seat position (tuned
   * for a 2.0 x 1.36 x 3.9 sedan) lands in a different place on every one of them — on the
   * scooter it landed INSIDE the bodywork and the rider was invisible, which is exactly what the
   * "occupied seat alignment" evidence exists to catch. Declaring the seat per asset is the
   * bounded fix: it is presentation data on the visual, and it changes no seat COUNT, occupancy
   * rule, ride eligibility or save field — `VehicleDef.seats` remains the gameplay authority.
   */
  occupants?: {
    driver: [number, number, number]
    passenger?: [number, number, number]
    /** Indicator sphere radius in world metres (CarMesh's is 0.24). */
    radius?: number
  }
  /**
   * Where this body's FUNCTIONAL night light sits (issue #42), in WORLD metres relative to the
   * prop's ground origin, plus the emissive bulb radius that stays inside its lamp head.
   *
   * The approved street-prop GLBs are geometry only: they carry no light, no emissive material
   * and no `KHR_lights_punctual` (the intake refuses all three). The repo's own night
   * illumination — the shared `lampBulbMaterial` bulb and the `lampGlowMaterial` ground pool
   * that `updateGlowMaterials` drives once per frame for the whole city — therefore has to be
   * told where THIS body's lamp head is, because it is not where the procedural one's is. The
   * vintage lantern hangs forward off a shepherd's crook and is not even the topmost geometry,
   * so a guessed anchor would bury the bulb in the pole or float it above the finial.
   *
   * Measured from the shipped vertices by the Wave-2 intake and recorded in the provenance;
   * `wave2Contract.test.ts` recomputes it. Presentation only — it adds no light source, changes
   * no lighting budget, and is ignored entirely whenever the procedural fallback renders.
   */
  nightLight?: {
    position: [number, number, number]
    bulbRadius: number
  }
}

const defaults = {
  scale: [1, 1, 1] as [number, number, number],
  rotation: [0, 0, 0] as [number, number, number],
  positionOffset: [0, 0, 0] as [number, number, number],
  attribution: null,
  license: null,
  enabled: false,
}

/**
 * Landmarks wired through LandmarkAsset. `glbPath` documents where the future
 * file is expected to live; `enabled: false` keeps fallbacks active until a
 * real, licensed file is dropped in and recorded in ASSET_CREDITS.md.
 */
const QUATERNIUS = {
  attribution: 'Quaternius — Downtown City MegaKit [Standard] (quaternius.com)',
  license: 'CC0-1.0',
}

export const ASSET_MANIFEST: AssetManifestEntry[] = [
  {
    ...defaults,
    id: 'building_apartment_01',
    label: 'Sunrise Apartments (player home)',
    category: 'city',
    // Issue #44 Wave 3: the owner-approved sprint apartment REPLACES the Quaternius
    // Building_Medium_2 on this id (that pack file had no other placement and is retired with
    // this wave; Building_Small_1 and Building_Large_2 stay — the gym and the backdrop tower
    // still use them). Nothing about the placement moves: position, the 9 × 7.5 × 9 authored
    // box, the collider, the south door anchor, the `apartment` interactable at [-12.5, 0, -9],
    // the label, the district and the occluder descriptor are all untouched.
    //
    // Measured local bbox 9.2293 × 24.9993 × 8.5305, origin at the base (min y = 0), bbox
    // centre off-origin by 0.013 on X. The body has no distinguishable entrance elevation —
    // the ground floor is windowed on all four sides and the balcony stack is centred on both
    // the +z and −z faces — so no yaw is applied and the model's own +z stays the front,
    // exactly as the outgoing pack model did.
    //
    // HEIGHT BINDS HERE, NOT THE FOOTPRINT, and that is a camera constraint rather than an
    // aesthetic one. `FollowCamera` sits at `player + (12, 18, 12)` with `near: −200`, and every
    // authored building in the city is shorter than that 18 m (tallest: building_tower_04 at
    // 17 m, a backdrop). A footprint fit would render this body at 24.31 m — roof 6.31 m ABOVE
    // the camera — and the camera then sits INSIDE the tower for any player within ~17 m on the
    // right bearing, filling the screen with the inside of the roof. Seven Wave 0
    // candidate-character baselines caught exactly that. So the fit takes MAX_RENDERED_HEIGHT
    // (15 m, 3 m of camera clearance) as a third bound:
    //   s = floor(min(4.5 / 4.62735, 4.5 / 4.27965, 15 / 24.9993) * 1e4) / 1e4 = 0.6   (HEIGHT binds)
    // → 5.5376 × 14.9996 × 5.1183.
    //
    // 15 m is not arbitrary: it is EXACTLY what the Quaternius Building_Medium_2 this replaces
    // already rendered at (25 × 0.60), down to the same 16.2 label height. The presentation
    // envelope of this placement is therefore preserved rather than grown, and its occlusion
    // behaviour — a 15 m body over an 8 m occluder box — is byte-for-byte the pre-existing
    // condition, which is what issue #44's "occlusion identity unchanged" requires.
    //
    // The cost is honest and documented: the body under-fills its 9 × 9 lot (half-extents 2.78
    // and 2.57 against 4.5). Filling the lot is worth less than a camera that never ends up
    // inside a building. `def.size` remains the sole authority for the collider, the occluder
    // box, routing and anchors.
    glbPath: 'assets/models/city/arch_apartment_01.glb',
    fallbackKey: 'BuildingMesh',
    scale: [0.6, 0.6, 0.6],
    rotation: [0, 0, 0],
    positionOffset: [0, 0, 0],
    labelHeight: 16.2,
    // One baked atlas: brick, windows, balconies and the mansard roof share a single texture.
    // Explicitly EMPTY means "expose no recolorable slot — retain the source colours"
    // (issue #44), replacing the pack model's wall/trim slots, which named Quaternius
    // materials that do not exist in this body.
    materialSlots: {},
    bounds: { width: 5.5376, height: 14.9996, depth: 5.1183 },
    renderedTopY: 14.9996,
    enabled: true,
    budget: { maxTriangles: 60000 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  {
    ...defaults,
    id: 'building_gym_01',
    label: 'Block Gym',
    category: 'city',
    // Block Gym: authored in Blender 5.2.5 in the lot's own frame (origin = lot centre at ground,
    // +z = south), so no scale/rotation/offset. Its south wall (z 3.43) and east wall (x 3.90) sit just
    // behind the existing window-overlay planes (3.45 / 3.92) and the poster.
    glbPath: 'assets/models/city/block_gym_01.glb',
    fallbackKey: 'BuildingMesh',
    scale: [1, 1, 1],
    rotation: [0, 0, 0],
    positionOffset: [0, 0, 0],
    labelHeight: 11.8,
    materialSlots: { wall: ['MAT_Brick'], trim: ['MAT_Trim'] },
    renderedTopY: 10.5587,
    enabled: true,
    budget: { maxTriangles: 60000 },
    attribution: 'BlockLife — original Blender-authored asset (Block Gym pilot)',
    license: 'Original (project license)',
  },
  {
    ...defaults,
    id: 'building_office_01',
    label: 'Nook Offices',
    category: 'city',
    // Issue #38 Wave 0: the owner-approved sprint office replaces the Quaternius pack model
    // on this id (the pack GLB stays — building_tower_01 still uses it). Model is
    // 5.244 × 9.999 × 5.338 with its origin at the base, so a UNIFORM 0.9501 matches the
    // authored 9.5 height exactly and lands 4.98 × 9.50 × 5.07 — strictly INSIDE the
    // authored 7×7 footprint. Colliders, entrance anchors, window overlays, labels and
    // occlusion still come from cityLayout, never from the model.
    // Issue #63 also projects this unchanged row onto Main St Offices and North Exchange (two 8 × 12 × 8
    // compiled lots, canonical west, yaw π/2), pinned in commercialOfficesContract.test.ts.
    glbPath: 'assets/models/city/arch_office_01.glb',
    fallbackKey: 'BuildingMesh',
    scale: [0.9501, 0.9501, 0.9501],
    rotation: [0, 0, 0],
    positionOffset: [0, 0, 0],
    labelHeight: 10.2,
    materialSlots: { wall: ['wall'] },
    renderedTopY: 9.5002,
    enabled: true,
    budget: { maxTriangles: 60000 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), assembled + texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  {
    ...defaults,
    ...QUATERNIUS,
    id: 'building_tower_01',
    label: 'Backdrop tower (west)',
    category: 'city',
    // Holds the Building_Large_2 archetype at backdrop scale (one download, cloned scene);
    // façade faces east, toward the city. Since issue #38 Wave 0 moved Nook Offices onto its
    // own sprint GLB, this is the only placement of this pack model.
    glbPath: 'assets/models/city/quaternius_building_large_2.glb',
    fallbackKey: 'BuildingMesh',
    scale: [0.48, 0.48, 0.48],
    rotation: [0, Math.PI / 2, 0],
    positionOffset: [3.84, 0, 0.48],
    materialSlots: { wall: ['MI_InteriorWall'], trim: ['MI_Trim_Dark', 'MI_Trim_MetalConcrete'] },
    renderedTopY: 13.44,
    enabled: true,
  },
  {
    ...defaults,
    id: 'arch_residential_house_01',
    label: 'Residential house archetype',
    category: 'city',
    // Issue #25: reusable low-poly house archetype (Meshy image→3D, lowpoly textured — 7936
    // tris, 1K texture), projected onto many gameplay ids via BuildingDef.visual. Uniform
    // scale fills the [5,4,5] template footprint (model ~1.7×1.9×1.4); the model is
    // center-origin, so the offset raises its base to the ground. Colliders/anchors come from
    // cityLayout, never the model. Stage A calibrated it on building_house_r1; issue #55's 5 x 5
    // slice reuses this row unchanged on ten more 5 x 5 lots (seven handwritten, three compiled),
    // facing-only with `maxScaleDeviation: 0`. No palette slots: the source colours ship as is.
    glbPath: 'assets/models/city/arch_residential_house_01.glb',
    fallbackKey: 'BuildingMesh',
    scale: [2.95, 2.95, 2.95],
    positionOffset: [0, 2.81, 0],
    labelHeight: 6.2,
    renderedTopY: 5.6214,
    enabled: true,
    budget: { maxTriangles: 60000 },
    attribution: 'Meshy AI — generated original low-poly asset (text→image→3D), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  {
    ...defaults,
    id: 'food_truck_01',
    label: "Maya's Snack Truck",
    category: 'city',
    glbPath: 'assets/models/city/food_truck_01.glb',
    fallbackKey: 'FoodTruckMesh',
  },
  {
    ...defaults,
    id: 'prop_job_kiosk_01',
    label: 'Job board kiosk',
    category: 'props',
    // Issue #25: Meshy image→3D low-poly kiosk (4703 tris, 1K texture). Uniform scale + base
    // offset fit the ~1.7×2.2×0.5 kiosk footprint (center-origin model); the collider stays
    // in CityColliders, so a missing GLB falls back to JobKioskMesh with no gameplay change.
    glbPath: 'assets/models/props/prop_job_kiosk_01.glb',
    fallbackKey: 'JobKioskMesh',
    scale: [1.3, 1.3, 1.3],
    positionOffset: [0, 1.24, 0],
    enabled: true,
    attribution: 'Meshy AI — generated original low-poly asset (text→image→3D), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  {
    ...defaults,
    id: 'building_townhomes_01',
    label: 'Residential apartment (Residential Street)',
    category: 'city',
    // Issue #44 Wave 3: the owner-approved sprint row house REPLACES the issue #21 §6 low-poly
    // apartment on this id (`blocklife_apartment_hq_01.glb` had no other placement and is
    // retired with this wave). The 7 × 6 × 7 authored lot, the collider, the south door anchor,
    // the "Townhomes — coming soon" label, the district and the occluder are all unchanged.
    //
    // Measured local bbox 7.8791 × 9 × 5.9839, origin at the base. The rendered cardinals show
    // the two front doors on the model's +z elevation and blank party walls on ±x, so the
    // model's own +z IS the front and the authored south door needs no yaw. Uniform fit to the
    // 7 × 7 lot from the measured half-extents:
    //   s = floor(min(3.5 / 3.96135, 3.5 / 2.99245) * 1e4) / 1e4 = 0.8835   (X binds)
    // → 6.9612 × 7.9515 × 5.2868, half-X 3.4998 of the lot's 3.5. At 7.95 m the body is
    // 2.55 m SHORTER than the 10.5 m model it replaces, so this placement's long-standing
    // presentation overhang above its 6 m box gets smaller, not larger.
    // Issue #55 (townhouse slice) also projects this row, unchanged, onto the three compiled townhouse
    // lots `s1_-1_s2`, `s1_-2_s2` and `s2_-1_n4` (7 × 6 × 7, facing-only, `maxScaleDeviation: 0`).
    glbPath: 'assets/models/city/arch_row_house_01.glb',
    fallbackKey: 'BuildingMesh',
    scale: [0.8835, 0.8835, 0.8835],
    rotation: [0, 0, 0],
    positionOffset: [0, 0, 0],
    labelHeight: 9.2,
    // One baked atlas (brick, render, doors, slate roof in a single texture) — no recolorable
    // slot is claimed, and the source colours ship as approved.
    materialSlots: {},
    bounds: { width: 6.9612, height: 7.9515, depth: 5.2868 },
    renderedTopY: 7.9515,
    enabled: true,
    budget: { maxTriangles: 60000 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  // ---- Issue #44 Integration Wave 3: four more approved sprint BUILDING bodies. Together with
  // the `building_apartment_01` and `building_townhomes_01` entries reconciled in place above,
  // six approved bodies project onto exactly NINE authored placements. Every authored building
  // id, position, `def.size` footprint, collider, door anchor, interaction, label, district,
  // streaming identity and occluder descriptor is untouched — only the pixels change, and each
  // placement keeps `BuildingMesh` as its LandmarkAsset fallback child.
  //
  // Every `scale` is the largest UNIFORM factor that keeps the MEASURED half-extents inside the
  // placement's authored `def.size` footprint AFTER the canonical-facing yaw AND keeps the body
  // short enough never to contain the camera, at 4 dp rounded DOWN:
  //   s = floor(min((w/2) / hx, (d/2) / hz, MAX_RENDERED_HEIGHT / sizeY) * 1e4) / 1e4
  // The height bound binds on the apartment and the hotel, the footprint on the other four.
  // Nothing here is guessed;
  // `wave3Contract.test.ts` recomputes every number from cityLayout's BUILDINGS and the
  // committed bytes, and the canonical facings come from rendered cardinal evidence, not from
  // filenames (see tests/visual/wave3-asset-visuals.spec.ts). ----
  {
    ...defaults,
    id: 'building_shop_01',
    label: 'Mini Mart (Main Street)',
    category: 'city',
    // Measured local bbox 4.9689 × 4 × 4.0494, origin at the base. Cardinals: the glazed
    // shopfront, its awning and the entrance are all on the model's +z elevation; ±x and −z are
    // blank render. The authored door is 'south' (+z), so canonical facing matches and no yaw
    // is applied. Uniform fit to the 6 × 6 lot:
    //   s = floor(min(3 / 2.48745, 3 / 2.02555) * 1e4) / 1e4 = 1.206   (X binds)
    // → 5.9925 × 4.824 × 4.8836 under a 6 × 5 × 6 authored box: the ONLY Wave-3 body that fits
    // inside its placement's procedural height as well as its footprint.
    // Issue #60 also projects this unchanged row onto Main St Mart and North Mart (two 6 × 5 × 6
    // compiled lots, yaw π), pinned in commercialMartsContract.test.ts; issue #61 onto Bay Supply
    // (the 6 × 5 × 6 Waterfront free lot, yaw π), pinned in commercialBaySupplyContract.test.ts.
    glbPath: 'assets/models/city/arch_shop_01.glb',
    fallbackKey: 'BuildingMesh',
    scale: [1.206, 1.206, 1.206],
    rotation: [0, 0, 0],
    positionOffset: [0, 0, 0],
    labelHeight: 6,
    materialSlots: {},
    bounds: { width: 5.9925, height: 4.824, depth: 4.8836 },
    renderedTopY: 4.824,
    enabled: true,
    budget: { maxTriangles: 60000 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  {
    ...defaults,
    id: 'arch_house_01',
    label: 'Detached-house archetype (issue #44 Wave 3 + issue #55 reuse, nine placements)',
    category: 'city',
    // The ONE reusable archetype of this wave: a single downloaded, cloned scene backs four
    // authored house placements — `building_house_01` (central), `building_house_r2` (north
    // residential), `building_house_w2` (west residential) and `building_house_s2` (south
    // residential) — through `BuildingDef.visual`, one per district exactly as issue #44 pins.
    // It is deliberately NOT applied to the other authored houses: `building_house_r1` keeps
    // the issue #25 `arch_residential_house_01` archetype and the remaining house shapes stay
    // procedural, so the streets keep their variety.
    //
    // Issue #55 then reuses this SAME row, unchanged, on five more lots with the identical
    // 5.5 x 5.5 footprint (`building_house_r4`, `_w4`, `_w6`, `_s4`, `_s6`), still facing-only.
    // The 5 x 5 lots take the SAME file through their own calibrated row, `arch_house_01_compact`
    // (five of them), or the terracotta `arch_residential_house_01` (ten) — never this 0.9515 fit.
    //
    // Measured local bbox 5.7735 × 4.9995 × 5.3216, origin at the base (the model's own ground
    // pad is inside that box). Cardinals: the front door, porch posts and steps are on the +z
    // elevation, the −z elevation is windows-only and ±x are gable ends — so the model's own
    // +z is the front and `canonicalFacing: 'south'` is measured, not assumed. Each placement's
    // own authored door then yaws the body (north → π, east → π/2, south → 0).
    //
    // All four placements share the same 5.5 × 5.5 authored footprint, so ONE uniform fit
    // serves all four and the per-placement projection is facing-only:
    //   s = floor(min(2.75 / 2.88995, 2.75 / 2.66315) * 1e4) / 1e4 = 0.9515   (X binds)
    // → 5.4935 × 4.757 × 5.0635, half-X 2.7497 of the lot's 2.75. The projections declare
    // `maxScaleDeviation: 0`, which pins the per-placement scale to exactly [1, 1, 1]: the one
    // placement with a different authored HEIGHT (`building_house_s2`, 4.2 vs 4.5) would
    // otherwise have squashed this approved body by 6.7% on Y alone, and issue #44 requires a
    // uniform scale with the source proportions preserved.
    glbPath: 'assets/models/city/arch_house_01.glb',
    fallbackKey: 'BuildingMesh',
    scale: [0.9515, 0.9515, 0.9515],
    rotation: [0, 0, 0],
    positionOffset: [0, 0, 0],
    materialSlots: {},
    bounds: { width: 5.4935, height: 4.757, depth: 5.0635 },
    renderedTopY: 4.757,
    enabled: true,
    budget: { maxTriangles: 60000 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  {
    ...defaults,
    id: 'arch_house_01_compact',
    label: 'Detached-house archetype, compact 5 x 5 calibration (issue #55)',
    category: 'city',
    // Issue #55's 5 x 5 slice: a second calibration ROW of the SAME file `arch_house_01.glb` — no
    // copied mesh, texture or GLB. One url means one cached parse; each placement clones its own
    // scene, and this row keeps its own load-branch counts. The `arch_house_01` row (0.9515) and
    // its nine 5.5 x 5.5 placements are untouched.
    //
    // Uniform fit to a 5 x 5 lot from the measured bytes (local bbox 5.773529 × 4.999471 × 5.321628,
    // origin at the base, measured +z front):
    //   s = floor(min(2.5 / 2.88995, 2.5 / 2.66315) * 1e4) / 1e4 = 0.865   (X binds)
    // → 4.9941 × 4.3245 × 4.6032, max half-extent 2.4998 of the lot's 2.5 under every cardinal yaw.
    // Placements (facing-only, `maxScaleDeviation: 0`): building_house_r5, building_house_w5 and
    // the compiled s2_-1_n2, s2_-1_s1 and s2_-1_s3.
    glbPath: 'assets/models/city/arch_house_01.glb',
    fallbackKey: 'BuildingMesh',
    scale: [0.865, 0.865, 0.865],
    rotation: [0, 0, 0],
    positionOffset: [0, 0, 0],
    materialSlots: {},
    bounds: { width: 4.9941, height: 4.3245, depth: 4.6032 },
    renderedTopY: 4.3245,
    enabled: true,
    budget: { maxTriangles: 60000 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  {
    ...defaults,
    id: 'building_garage_01_yard',
    label: 'Garage (Industrial Yard, wide calibration)',
    category: 'city',
    // The SAME shipped file and bytes as `building_garage_01`, at a SECOND calibration for the
    // yard's wider [10, 7, 9] warehouse lots -- the established separate-row pattern
    // (`arch_house_01_compact` reuses `arch_house_01.glb` the same way). No new asset, no new
    // bytes, and the 0.6304 row it sits beside is untouched.
    //
    // Why these lots and not the [10, 7, 9] `building_warehouse_01`: this row's `rotation` is the
    // same [0, -pi/2, 0], so a lot declaring `canonicalFacing: 'west'` with a SOUTH door composes
    // to a zero net yaw -- exactly how w2/w4 already mount -- which puts BOTH decorated
    // elevations in view of the fixed camera (the twin shutters on +z toward the road, the third
    // on +x). `building_warehouse_01`'s door is WEST, which hides the twin shutters; it stays
    // procedural.
    //
    // Fit, measured from the bytes at the composed zero yaw (local bbox 11.0906 x 6 x 7.6682,
    // origin at the base). World X binds:
    //   half-extents 4.66297 / 3.22501 in a 5 / 4.5 half-lot -> slack 0.33703 / 1.27499 per side,
    //   both inside the 1.93 ceiling and proportioned like the shipped w2/w4 fit (0.50 / 1.08).
    //   top 5.04 under the authored 7 m box and far under the 15 m camera limit.
    glbPath: 'assets/models/city/arch_repair_garage_01.glb',
    fallbackKey: 'BuildingMesh',
    scale: [0.84, 0.84, 0.84],
    rotation: [0, -Math.PI / 2, 0],
    positionOffset: [0, 0, 0],
    labelHeight: 6.5,
    materialSlots: {},
    // MODEL-LOCAL extents at this scale, the convention every other entry uses; the -pi/2 yaw
    // swaps them in world space, so this body renders 6.4413 wide x 9.3161 deep on the lot.
    bounds: { width: 9.3161, height: 5.04, depth: 6.4413 },
    renderedTopY: 5.04,
    enabled: true,
    budget: { maxTriangles: 60000 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  {
    ...defaults,
    id: 'building_garage_01',
    label: 'Garage (Industrial / Market Strip)',
    category: 'city',
    // Measured local bbox 11.0906 × 6 × 7.6682, origin at the base. Cardinals: the pair of
    // orange roller shutters — this body's signature entrance — is on the model's +z (long)
    // elevation, with a third single shutter on +x and blank cladding on −z / −x. Canonical
    // facing is therefore 'south', and the authored 'west' door yaws the body by −π/2 so those
    // two shutters point at the industrial road, which is what "entrance access preserved"
    // means for this placement.
    //
    // That yaw swaps the axes against the lot, and the fit is computed AFTER it: the model's
    // 11.09 m shutter elevation lands on the lot's 7 m depth, not its 8 m width.
    //   s = floor(min(4 / 3.83935, 3.5 / 5.55125) * 1e4) / 1e4 = 0.6304   (world Z binds)
    // → 4.834 (x) × 3.7824 × 6.9915 (z), half-Z 3.4995 of the lot's 3.5. The body deliberately
    // under-fills the lot's WIDTH by 1.58 m per side: preserving the authored west door is
    // worth more than filling the lot, and the same trade already shipped on
    // `building_office_01` in Wave 0 (4.98 in a 7-wide lot).
    glbPath: 'assets/models/city/arch_repair_garage_01.glb',
    fallbackKey: 'BuildingMesh',
    scale: [0.6304, 0.6304, 0.6304],
    rotation: [0, -Math.PI / 2, 0],
    positionOffset: [0, 0, 0],
    labelHeight: 5,
    materialSlots: {},
    // MODEL-LOCAL extents at this scale, the same convention every other entry uses; the −π/2
    // yaw swaps them in world space, so this body renders 4.834 wide × 6.9915 deep on the lot.
    bounds: { width: 6.9915, height: 3.7824, depth: 4.834 },
    renderedTopY: 3.7824,
    enabled: true,
    budget: { maxTriangles: 60000 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  {
    ...defaults,
    id: 'building_gate_hotel_01',
    label: 'Hotel (Downtown Gateway)',
    category: 'city',
    // Measured local bbox 9.1418 × 18 × 10.1352, origin at the base. Cardinals: this is a
    // symmetric corner-block hotel with a canopied double-door entrance on EVERY elevation, so
    // there is no single "wrong" front — which makes the fit, not the entrance, the tie-breaker.
    // Declaring 'south' canonical and yawing −π/2 for the authored west door puts the centred
    // canopy of the model's +z elevation on the road side and fits the lot markedly better than
    // the un-yawed alternative. But HEIGHT binds before either footprint axis does: at 18 m tall
    // this is the second body after the apartment that MAX_RENDERED_HEIGHT catches, and the rule
    // is applied uniformly rather than special-cased.
    //   s = floor(min(4.5 / 5.07685, 4 / 4.57985, 15 / 18) * 1e4) / 1e4 = 0.8333   (HEIGHT binds)
    // → 8.4457 (x) × 14.9994 × 7.6179 (z). Unlike the apartment this body never actually
    // contained the camera (its 15.72 m roof was already below the 18 m rig), so the 0.72 m it
    // gives up is margin, not a defect fix — but one ceiling for every body is worth more than
    // 0.72 m on one facade, and it keeps the derivation a single line.
    glbPath: 'assets/models/city/arch_hotel_01.glb',
    fallbackKey: 'BuildingMesh',
    scale: [0.8333, 0.8333, 0.8333],
    rotation: [0, -Math.PI / 2, 0],
    positionOffset: [0, 0, 0],
    labelHeight: 16.2,
    materialSlots: {},
    // MODEL-LOCAL extents at this scale, the same convention every other entry uses; the −π/2
    // yaw swaps them in world space, so this body renders 8.4457 wide × 7.6179 deep on the lot.
    bounds: { width: 7.6179, height: 14.9994, depth: 8.4457 },
    renderedTopY: 14.9994,
    enabled: true,
    budget: { maxTriangles: 60000 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  // ---- Street props (Quaternius pack, decorative — no colliders) ----
  {
    ...defaults,
    ...QUATERNIUS,
    id: 'prop_ac_unit_01',
    label: 'Wall AC unit',
    category: 'props',
    glbPath: 'assets/models/props/quaternius_prop_acunit.glb',
    fallbackKey: 'ACUnitFallback',
    enabled: true,
  },
  {
    ...defaults,
    ...QUATERNIUS,
    id: 'prop_bollard_01',
    label: 'Sidewalk bollard',
    category: 'props',
    glbPath: 'assets/models/props/quaternius_prop_bollard.glb',
    fallbackKey: 'BollardFallback',
    enabled: true,
  },
  {
    ...defaults,
    ...QUATERNIUS,
    id: 'prop_street_planter_01',
    label: 'Concrete street planter',
    category: 'props',
    glbPath: 'assets/models/props/quaternius_prop_plantersingle.glb',
    fallbackKey: 'PlanterFallback',
    // Pack planter is 2×2 m — scaled to sit politely in front of shops.
    scale: [0.55, 0.55, 0.55],
    enabled: true,
  },
  {
    ...defaults,
    ...QUATERNIUS,
    id: 'prop_manhole_01',
    label: 'Manhole cover',
    category: 'props',
    glbPath: 'assets/models/props/quaternius_prop_manholecover.glb',
    fallbackKey: 'ManholeFallback',
    // Sits a hair above the asphalt plane to avoid z-fighting.
    positionOffset: [0, 0.012, 0],
    enabled: true,
  },
  {
    ...defaults,
    ...QUATERNIUS,
    id: 'prop_drain_01',
    label: 'Street drain',
    category: 'props',
    glbPath: 'assets/models/props/quaternius_prop_drain.glb',
    fallbackKey: 'DrainFallback',
    positionOffset: [0, 0.012, 0],
    enabled: true,
  },
  // ---- Vehicles (issue #21 §5): a GLB body projects onto the ONE driving shell.
  // enabled:false keeps the procedural CarMesh until a real, licensed GLB is dropped
  // in and its material slots verified via the asset-report. Physics/footprint always
  // come from getActiveVehicleProjection(), never the model. ----
  {
    ...defaults,
    id: 'vehicle_compact_car_01',
    label: 'Compact Car (drivable shell)',
    category: 'vehicles',
    glbPath: 'assets/models/vehicles/compact_sedan_01.glb',
    fallbackKey: 'CarMesh',
    // Issue #38 Wave 0: the owner-approved sprint sedan body projects onto the SAME one
    // physical shell. Measured bbox 1.8963 × 0.8432 × 0.9320 (length X, up Y, width Z),
    // origin at the wheels (min Y = 0, so no vertical offset is needed).
    //
    // SCALE IS APPLIED IN LOCAL SPACE, BEFORE the 90° yaw — so local X drives world LENGTH
    // (+z, the shell's nose axis) and local Z drives world WIDTH. Getting that mapping
    // backwards produced a 1.87 m × 4.07 m shell (issue #38 Codex review, finding 4).
    //   scale.x = 3.81 / 1.8963 = 2.0092  -> world length 3.810
    //   scale.y = 1.61 / 0.8432 = 1.9094  -> world height 1.610
    //   scale.z = 2.00 / 0.9320 = 2.1459  -> world width  2.000
    // matching the CarMesh reference footprint 2.00 × 1.61 × 3.81 that the previous GLB hit.
    // `wave0Contract.test.ts` recomputes this projection so the axes cannot silently swap.
    // Physics, tuning, occupants, lights, theft, ownership and save all still come from
    // getActiveVehicleProjection().
    scale: [2.0092, 1.9094, 2.1459],
    rotation: [0, Math.PI / 2, 0],
    positionOffset: [0, 0, 0],
    enabled: true,
    budget: { maxTriangles: 40000 },
    materialSlots: { paint: ['paint'] },
    attribution: 'Meshy AI — generated original low-poly asset (text→image→3D), normalized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
    bounds: { width: 2.0, height: 1.61, depth: 3.81 },
  },
  // Issue #21 §10: the other three ownable classes ship distinct GLB bodies (all
  // ≤12k tris, single normalized `paint` material). Projected onto the ONE shell
  // exactly like the Compact — physics/footprint always from getActiveVehicleProjection().
  // Scales fill the CarMesh reference footprint (~2×1.6×3.9); Vehicle.tsx's meshScale
  // then adapts to each class collider. Origin is at the wheels (remesh origin=bottom).
  {
    ...defaults,
    id: 'vehicle_scooter_01',
    label: 'City Scooter (drivable shell)',
    category: 'vehicles',
    glbPath: 'assets/models/vehicles/scooter_01.glb',
    fallbackKey: 'CarMesh',
    // Issue #40 Wave 1: the owner-approved sprint scooter projects onto the SAME one physical
    // shell. Measured local bbox 1.8977 × 1.4394 × 0.9071 (length X, up Y, width Z), origin at
    // the wheels (min Y = 0), so no vertical offset is needed.
    //
    // TWO factors decide the rendered size, and both must be in the derivation:
    //   1. this scale, applied in LOCAL space BEFORE the 90° yaw — so local X drives world
    //      LENGTH and local Z drives world WIDTH (the axis swap issue #38's review caught on
    //      the sedan). The model's nose is at local −X, which the +π/2 yaw maps onto the
    //      shell's +z nose (CarMesh puts its headlights at z = +1.96).
    //   2. `shellMeshScale(veh_scooter.collider)` = [0.55, 0.909091, 0.55], which the one shell
    //      applies to its whole mesh group in WORLD axes. Ignoring it renders the body at 0.55×.
    //
    // So this scale is chosen to CANCEL that non-uniform factor — scale.i = k / meshScale — which
    // makes the RENDERED body exactly uniform (its authored proportions ship undistorted) at
    //   k = min(2·1.1·0.97 / 1.8977, 2·0.55·0.97 / 0.9071) = min(1.124519, 1.176276) = 1.1245192
    // → 2.1339 long × 1.6185 tall × 1.0200 wide, strictly inside the 2.2 × 1.1 class footprint.
    // `wave1Contract.test.ts` recomputes all of this from vehicleRegistry + shellMeshScale.
    scale: [2.0445, 1.2369, 2.0445],
    rotation: [0, Math.PI / 2, 0],
    positionOffset: [0, 0, 0],
    enabled: true,
    budget: { maxTriangles: 40000 },
    // Issue #40: this body is ONE BAKED ATLAS — windows, lights, tyres and trim live in the same
    // texture as the panels — so it exposes NO clean recolorable body slot. An explicitly EMPTY
    // map means "retain the source paint": the variant system isolates nothing and tints nothing,
    // instead of recoloring the whole atlas and falsely claiming per-panel paint. Customization
    // and save state are untouched — the selected paint is still stored, still shown in the
    // Garage, and still tints the procedural fallback shell. Re-authoring the body with real
    // material segmentation is what unlocks a real `paint` slot here.
    materialSlots: {},
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
    // The ACTIVE (driven) projection — see docs/ASSET_INTEGRATION_WAVE_1.md for the parked-mesh
    // divergence, which is a pre-existing renderer behaviour this wave does not change.
    bounds: { width: 1.02, height: 1.6185, depth: 2.1339 },
    // Rider seated on the scooter's saddle: centred laterally (single-track), just behind the
    // body's midpoint, head clear of the 1.62 m silhouette so it reads as a rider rather than
    // disappearing into the bodywork.
    occupants: { driver: [0, 1.28, -0.16], radius: 0.2 },
  },
  {
    ...defaults,
    id: 'vehicle_utility_van_01',
    label: 'Utility Van (drivable shell)',
    category: 'vehicles',
    glbPath: 'assets/models/vehicles/utility_van_01.glb',
    fallbackKey: 'CarMesh',
    // Issue #40 Wave 1. Measured local bbox 1.8979 × 1.2643 × 0.9323 (length X, up Y, width Z),
    // origin at the wheels. Same two-factor rule as the scooter above, with
    // `shellMeshScale(veh_van.collider)` = [1.2, 1.272727, 1.25].
    //
    // k = min(2·2.5·0.97 / 1.8979, 2·1.2·0.97 / 0.9323) = min(2.555456, 2.497050) = 2.4970503
    // WIDTH binds here, not length — this high-roof van is proportionally wider than the class
    // footprint's length:width ratio, so filling the length would have overhung the width.
    // → 4.7391 long × 3.1569 tall × 2.3279 wide, inside the 5.0 × 2.4 class footprint.
    // The 3.16 m height is the approved model's own high-roof-plus-roof-rack proportion carried
    // through undistorted (2.0× the compact's 1.61 m, close to a real Sprinter vs hatchback).
    scale: [1.9976, 1.9619, 2.0808],
    rotation: [0, Math.PI / 2, 0],
    positionOffset: [0, 0, 0],
    enabled: true,
    budget: { maxTriangles: 40000 },
    // Issue #40: this body is ONE BAKED ATLAS — windows, lights, tyres and trim live in the same
    // texture as the panels — so it exposes NO clean recolorable body slot. An explicitly EMPTY
    // map means "retain the source paint": the variant system isolates nothing and tints nothing,
    // instead of recoloring the whole atlas and falsely claiming per-panel paint. Customization
    // and save state are untouched — the selected paint is still stored, still shown in the
    // Garage, and still tints the procedural fallback shell. Re-authoring the body with real
    // material segmentation is what unlocks a real `paint` slot here.
    materialSlots: {},
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
    bounds: { width: 2.3279, height: 3.1569, depth: 4.7391 },
    // Two seats read at the WINDSCREEN APERTURE, which is where this body can actually show them.
    // Measured height profile along the van's length: the nose is 1.32 m, the raked windscreen
    // climbs from 2.13 m at z≈1.2 to the roof, and from z≈1.0 rearward the body is a closed
    // 3.15 m box. Occupants seated inside that cab (tried at z 0.72) are under an opaque roof and
    // behind baked-dark glass — invisible from the shipped isometric camera, which is exactly
    // what issue #40's "driver/passenger alignment" evidence has to show. So the indicators sit
    // at the glass line rather than behind it, spread wide enough that the near one does not
    // eclipse the far one. The sedan's 1.25 m seat would have put both down in the engine bay.
    occupants: { driver: [-0.62, 2.02, 1.38], passenger: [0.62, 2.02, 1.38], radius: 0.24 },
  },
  {
    ...defaults,
    id: 'vehicle_sports_car_01',
    label: 'Premium Sports Car (drivable shell)',
    category: 'vehicles',
    glbPath: 'assets/models/vehicles/sports_car_01.glb',
    fallbackKey: 'CarMesh',
    // Issue #40 Wave 1. Measured local bbox 1.8948 × 0.5636 × 0.8620 (length X, up Y, width Z),
    // origin at the wheels. Same two-factor rule as the scooter above, with
    // `shellMeshScale(veh_sports.collider)` = [1.05, 0.909091, 1.0].
    //
    // k = min(2·2.0·0.97 / 1.8948, 2·1.05·0.97 / 0.8620) = min(2.047710, 2.363109) = 2.0477095
    // → 3.8800 long × 1.1540 tall × 1.7650 wide, inside the 4.0 × 2.1 class footprint: longer
    // than the compact and markedly lower (1.15 m vs 1.61 m), which is the coupe silhouette.
    scale: [2.0477, 2.2524, 1.9501],
    rotation: [0, Math.PI / 2, 0],
    positionOffset: [0, 0, 0],
    enabled: true,
    budget: { maxTriangles: 40000 },
    // Issue #40: this body is ONE BAKED ATLAS — windows, lights, tyres and trim live in the same
    // texture as the panels — so it exposes NO clean recolorable body slot. An explicitly EMPTY
    // map means "retain the source paint": the variant system isolates nothing and tints nothing,
    // instead of recoloring the whole atlas and falsely claiming per-panel paint.
    //
    // Issue #50 KEEPS that empty map — a whole-material tint is still the wrong answer and must stay
    // unavailable — and adds `paintMask` below, which is the right one: the same atlas, with a
    // DERIVED per-texel mask that confines the recolor to the panels, and a derived split that gives
    // the four wheels real pivots. Wave 1 said "re-authoring the body with real material
    // segmentation is what unlocks a real `paint` slot here"; the segmentation is now derived
    // offline from the approved body itself, with no re-author and no paid call.
    materialSlots: {},
    paintMask: {
      path: 'assets/models/vehicles/sports_car_01_paint_contribution.png',
      bodyMaterial: 'paint_body',
      wheelMaterial: 'paint_wheel',
      // The DOMINANT painted colour of the atlas — the flat panel yellow, measured by the intake
      // step as the mode of the matched cluster (253.04, 211.31, 2.23) and recorded in
      // docs/asset-provenance/wave1-provenance.json. The renderer divides the CONTRIBUTION's luma
      // by this one's, so it must be the UNSHADED colour: the cluster's MEAN (220.7, 183.9, 10.5)
      // is pulled down by every crease and shadow and would brighten the whole car. A contract
      // test asserts this string still equals what the pipeline measured.
      referenceColor: '#fdd302',
      // Centre height == rolling radius: the wheels sit on y = 0 in the model's local space.
      wheelNodes: [
        { name: 'wheel_xneg_zneg', radius: 0.140895 },
        { name: 'wheel_xneg_zpos', radius: 0.140832 },
        { name: 'wheel_xpos_zneg', radius: 0.140785 },
        { name: 'wheel_xpos_zpos', radius: 0.141248 },
      ],
      // Measured, not chosen: 1.04 is the largest radial scale at which NONE of the four wheels
      // intersects the body. 1.05 already produces 217 intersecting triangle pairs and the
      // advertised off-road 1.18 produces 806 — the tyre passes straight through the wing. The
      // clearance test recomputes both halves of that from the shipped bytes.
      maxWheelRadiusScale: 1.04,
    },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
    bounds: { width: 1.765, height: 1.154, depth: 3.88 },
    // Low cabin set back from the long nose: this coupe is only 1.15 m tall, so the sedan's
    // 1.25 m seat floated the occupants above the roof.
    occupants: { driver: [-0.34, 1.02, -0.22], passenger: [0.34, 1.02, -0.22], radius: 0.22 },
  },
  // ---- Characters (issue #21 §4): CANONICAL catalog row. The rig-specific detail
  // (skeleton/clips/slots/bounds) lives in characterManifest.ts CHARACTER_ASSETS; a
  // consistency test asserts each character id here matches that def. Characters render
  // through AnimatedCharacter, never LandmarkAsset, so `enabled` here is catalog-only. ----
  {
    ...defaults,
    id: 'blocklife_person',
    label: 'BlockLife person (default rig)',
    category: 'characters',
    glbPath: 'assets/models/characters/blocklife_person.glb',
    fallbackKey: 'blocklife_primitive',
    enabled: true,
    budget: { maxTriangles: 45000 },
    attribution: 'BlockLife — original in-repo authored rig (scripts/buildCharacterGlb.mjs)',
    license: 'Original (project license)',
  },
  {
    ...defaults,
    id: 'blocklife_female_01',
    label: 'Female civilian humanoid (§21 §4)',
    category: 'characters',
    glbPath: 'assets/models/characters/blocklife_female_01.glb',
    fallbackKey: 'blocklife_primitive',
    enabled: true,
    budget: { maxTriangles: 25000 },
    attribution: 'Meshy AI — generated original low-poly humanoid (text→image→3D→rig), remeshed + texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  {
    ...defaults,
    id: 'blocklife_male_01',
    label: 'Male civilian humanoid (§21 §4)',
    category: 'characters',
    glbPath: 'assets/models/characters/blocklife_male_01.glb',
    fallbackKey: 'blocklife_primitive',
    enabled: true,
    budget: { maxTriangles: 25000 },
    attribution: 'Meshy AI — generated original low-poly humanoid (text→image→3D→rig), remeshed + texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  // ---- Issue #38 Integration Wave 0 CANDIDATE characters. Each ships as ONE
  // production GLB carrying all three semantic clips (Idle / Walk / Run) on the canonical
  // 24-bone c432d433d51d skeleton — assembled by scripts/asset-intake/buildWave0.mjs from the
  // three per-clip sprint sources, which share a byte-identical mesh/texture/skeleton. No second
  // character or animation system; the primitive fallback stays authoritative on load failure.
  //
  // OWNER DECISION 2026-08-31: these carry ONE baked material and so cannot expose the
  // recolorable slots the save-backed player wardrobe and the issue #23 identity axes require.
  // They are therefore CANDIDATE assets — present, valid and loadable, but deliberately NOT the
  // player and NOT named by any NPC def. See CANDIDATE_CHARACTER_ASSET_IDS. ----
  {
    ...defaults,
    id: 'blocklife_kabir_01',
    label: 'Kabir Sen — candidate character (issue #38 Wave 0, not in a runtime slot)',
    category: 'characters',
    glbPath: 'assets/models/characters/blocklife_kabir_01.glb',
    fallbackKey: 'blocklife_primitive',
    enabled: true,
    budget: { maxTriangles: 45000 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), assembled + texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  {
    ...defaults,
    id: 'blocklife_ravi_01',
    label: 'Ravi Sharma — candidate character (issue #38 Wave 0, not in a runtime slot)',
    category: 'characters',
    glbPath: 'assets/models/characters/blocklife_ravi_01.glb',
    fallbackKey: 'blocklife_primitive',
    enabled: true,
    budget: { maxTriangles: 25000 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), assembled + texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  // ---- Issue #38 Wave 0 prop: the park bench projects onto the EXISTING `bench` prop type.
  // Placements, solidity and collision stay in cityLayout/PROP_SOLIDITY; the procedural
  // <Bench /> remains the LandmarkAsset fallback child. No duplicate prop, no new collider. ----
  {
    ...defaults,
    id: 'prop_park_bench_01',
    label: 'Park bench (issue #38 Wave 0)',
    category: 'props',
    glbPath: 'assets/models/props/prop_park_bench_01.glb',
    fallbackKey: 'Bench',
    // Model 1.899 × 0.991 × 0.828, origin at its base. Uniform 0.7729 is the largest scale that
    // fits ENTIRELY inside the authored bench visual bounds (half [0.9, 0.32], vertical [0, 1.06])
    // in propPlacement.ts, so the placement validators keep passing unchanged.
    scale: [0.7729, 0.7729, 0.7729],
    rotation: [0, 0, 0],
    positionOffset: [0, 0, 0],
    enabled: true,
    budget: { maxTriangles: 10000 },
    materialSlots: { paint: ['bench'] },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), assembled + texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  // ---- Issue #42 Wave 2: three approved sprint props project onto the EXISTING `street_lamp`,
  // `hydrant` and `trash_can` prop types. Every authored placement id, collider, PROP_SOLIDITY
  // entry and PROP_PLACEMENT envelope stays exactly where it is — only the pixels change, and
  // each type's procedural component remains the LandmarkAsset fallback.
  //
  // Each `scale` is the largest UNIFORM factor that keeps the MEASURED source bbox entirely
  // inside that type's authored visual envelope in `propPlacement.ts`, at 4 dp rounded DOWN:
  //   s = floor(min(visualHalf.x / extX, visualHalf.z / extZ, verticalSpan / sizeY) * 1e4) / 1e4
  // Nothing here is guessed or inherited from the Wave 0 bench; `wave2Contract.test.ts`
  // recomputes every number from PROP_PLACEMENT and the committed bytes. ----
  {
    ...defaults,
    id: 'prop_streetlight_01',
    label: 'Vintage lantern streetlight (issue #42 Wave 2)',
    category: 'props',
    glbPath: 'assets/models/props/prop_streetlight_01.glb',
    fallbackKey: 'StreetLamp',
    // Model 0.2919 x 1.8993 x 0.4166, origin at its base. The Z envelope binds first (the
    // lantern reaches z +0.2074 and the base plinth z -0.2092, against the authored 0.26
    // half-extent), so the lamp lands 0.3627 x 2.3599 x 0.5176 — well inside the authored
    // 4.11 vertical span rather than filling it. Preserving PROP_PLACEMENT is the constraint
    // (issue #42), so the envelope decides the height, not the other way round.
    scale: [1.2425, 1.2425, 1.2425],
    rotation: [0, 0, 0],
    positionOffset: [0, 0, 0],
    enabled: true,
    budget: { maxTriangles: 10000, maxTexture: 512 },
    // One baked atlas: pole, lantern glass and finial share a single texture. Explicitly EMPTY
    // means "expose no recolorable slot — retain the source colours" (issue #42), the same
    // honest declaration Wave 1 made for the baked vehicle bodies.
    materialSlots: {},
    bounds: { width: 0.3627, height: 2.3599, depth: 0.5176 },
    // The lantern head measured from the shipped vertices, scaled by the projection above. The
    // bulb radius is the head's SMALLEST half-extent, so the emissive sphere stays inside the
    // lantern body instead of poking through its glass.
    nightLight: { position: [-0.0011, 1.8882, 0.1055], bulbRadius: 0.1522 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  {
    ...defaults,
    id: 'prop_fire_hydrant_01',
    label: 'Fire hydrant, blank barrel (issue #42 Wave 2)',
    category: 'props',
    glbPath: 'assets/models/props/prop_fire_hydrant_01.glb',
    fallbackKey: 'Hydrant',
    // Model 1.3191 x 2.0000 x 0.9286. The approved source's origin is CENTRED (minY -1), so the
    // intake grounded it with a root-node translation of +1 — mesh accessors untouched — and the
    // shipped file measures minY 0. No manifest offset is therefore needed, and none is used.
    // The X envelope binds (the side caps reach x +/-0.6596 against the authored 0.2 half-extent).
    scale: [0.3031, 0.3031, 0.3031],
    rotation: [0, 0, 0],
    positionOffset: [0, 0, 0],
    enabled: true,
    budget: { maxTriangles: 10000, maxTexture: 512 },
    materialSlots: {},
    bounds: { width: 0.3998, height: 0.6062, depth: 0.2815 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  {
    ...defaults,
    id: 'prop_trash_bin_01',
    label: 'Street trash bin (issue #42 Wave 2)',
    category: 'props',
    glbPath: 'assets/models/props/prop_trash_bin_01.glb',
    fallbackKey: 'TrashCan',
    // Model 0.8586 x 1.8976 x 0.9026, origin at its base. Height binds here (the authored 0.92
    // vertical span against a 1.8976-tall source), landing 0.4162 x 0.9200 x 0.4376 — the bin
    // fills its authored envelope's height exactly and stays inside its 0.32 half-extents.
    scale: [0.4848, 0.4848, 0.4848],
    rotation: [0, 0, 0],
    positionOffset: [0, 0, 0],
    enabled: true,
    budget: { maxTriangles: 10000, maxTexture: 512 },
    materialSlots: {},
    bounds: { width: 0.4162, height: 0.92, depth: 0.4376 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  // ---- Issue #47 Integration Wave 4: FOUR named-resident bodies. Each ships as ONE production
  // GLB carrying all three semantic clips (Idle / Walk / Run) on the canonical 24-bone
  // c432d433d51d skeleton, assembled by scripts/asset-intake/buildWave4.mjs from that ONE
  // character's three per-clip sprint sources, which share a byte-identical mesh/texture/skeleton.
  // No second character or animation system; the procedural `blocklife_person` stays the
  // authoritative fallback on load failure, and it keeps that NPC's full registry appearance.
  //
  // STRICT 1:1. Each body is named by exactly ONE NPC and may back no other (issue #47:
  // "No identity swapping", "no cross-character reuse"). `wave4Contract.test.ts` gates that
  // against `WAVE4_NAMED_BODIES` and `NPC_DEFS`. The PLAYER is untouched and stays
  // `blocklife_person`: a baked single-material body cannot expose the recolorable slots the
  // save-backed wardrobe needs, so `PLAYER_CHARACTER_ASSET_ID` never points at one of these. ----
  {
    ...defaults,
    id: 'blocklife_maya_01',
    label: 'Maya Okafor — named resident body (issue #47 Wave 4)',
    category: 'characters',
    glbPath: 'assets/models/characters/blocklife_maya_01.glb',
    fallbackKey: 'blocklife_primitive',
    enabled: true,
    budget: { maxTriangles: 25000 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), assembled + texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  {
    ...defaults,
    id: 'blocklife_bruno_01',
    label: 'Bruno Castillo — named resident body (issue #47 Wave 4)',
    category: 'characters',
    glbPath: 'assets/models/characters/blocklife_bruno_01.glb',
    fallbackKey: 'blocklife_primitive',
    enabled: true,
    budget: { maxTriangles: 25000 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), assembled + texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  {
    ...defaults,
    id: 'blocklife_kim_01',
    label: 'Officer Kim — named resident body (issue #47 Wave 4)',
    category: 'characters',
    glbPath: 'assets/models/characters/blocklife_kim_01.glb',
    fallbackKey: 'blocklife_primitive',
    enabled: true,
    budget: { maxTriangles: 25000 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), assembled + texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  {
    ...defaults,
    id: 'blocklife_nisha_01',
    label: 'Nisha Rao — named resident body (issue #47 Wave 4)',
    category: 'characters',
    glbPath: 'assets/models/characters/blocklife_nisha_01.glb',
    fallbackKey: 'blocklife_primitive',
    enabled: true,
    budget: { maxTriangles: 25000 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), assembled + texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  // ---- Issue #47 Wave 4: FOUR parked-vehicle bodies projecting onto the EXISTING authored
  // `parked_car` / `parked_truck` PROP placements. These are scenery, not gameplay: they are
  // NOT vehicle classes, carry no `VehicleDef`, no collider, no seats, no tuning, no ownership
  // and no save field. `PROP_SOLIDITY` still owns collision and `cityLayout`/the authoring kit
  // still own every position, rotation, id and streaming membership. `CarMesh` / `TruckMesh`
  // stay the LandmarkAsset fallback, so a failed load restores the pre-wave street exactly,
  // per-placement `def.color` included.
  //
  // Each `scale` is the largest UNIFORM factor that keeps the MEASURED source bbox entirely
  // inside that prop type's AUTHORED visual envelope in `propPlacement.ts`, at 4 dp rounded
  // DOWN, computed AFTER the +π/2 yaw that puts the model's own length axis (local X) on the
  // placement's longitudinal axis (local Z) — the same convention `vehicle_compact_car_01`
  // already ships:
  //   s = floor(min((2·visualHalf.z) / sizeX, (2·visualHalf.x) / sizeZ, vertical[1] / sizeY) * 1e4) / 1e4
  // Issue #47 forbids a body that "exceeds its authored envelope", so the envelope decides the
  // size and the bodies under-fill rather than the table being widened to suit them.
  // `wave4Contract.test.ts` recomputes every number from PROP_PLACEMENT and the committed bytes.
  //
  // `bounds` is stated in the placement's LOCAL frame after that yaw: width = across the street,
  // depth = along it. ----
  {
    ...defaults,
    id: 'vehicle_parked_hatchback_01',
    label: 'Parked hatchback body (issue #47 Wave 4, parked_car placements)',
    category: 'vehicles',
    glbPath: 'assets/models/vehicles/parked_hatchback_01.glb',
    fallbackKey: 'CarMesh',
    // Model 1.8985 × 0.6538 × 0.8078, origin at its base. LENGTH binds: at s = 2.1068 the body
    // is 3.9998 long against the authored 4.0 envelope, 1.3774 tall against 1.4, and 1.7019
    // wide against 2.0. The only approved car body that fills the authored envelope's length —
    // it lands within 0.1 % of the procedural CarMesh's own 3.9 m, so the street's scale
    // hierarchy is preserved rather than shrunk.
    scale: [2.1068, 2.1068, 2.1068],
    rotation: [0, Math.PI / 2, 0],
    positionOffset: [0, 0, 0],
    enabled: true,
    budget: { maxTriangles: 25000 },
    // One baked atlas: panels, glass, lights and tyres share a single texture, so no recolorable
    // slot is claimed and the approved source paint ships as authored (the Wave 1 rule).
    materialSlots: {},
    bounds: { width: 1.7019, height: 1.3774, depth: 3.9998 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  {
    ...defaults,
    id: 'vehicle_parked_pickup_01',
    label: 'Parked pickup body (issue #47 Wave 4, parked_car placements)',
    category: 'vehicles',
    glbPath: 'assets/models/vehicles/parked_pickup_01.glb',
    fallbackKey: 'CarMesh',
    // Model 1.8975 × 0.802 × 0.8481, origin at its base. HEIGHT binds: at s = 1.7455 the body
    // fills the authored 1.4 ceiling exactly and lands 3.3121 long × 1.4804 wide. It therefore
    // under-fills the 4.0 envelope by 0.69 m — deliberately, because the authored envelope is
    // the contract and 3.31 m is a real small-utility-pickup length, not a distorted one.
    scale: [1.7455, 1.7455, 1.7455],
    rotation: [0, Math.PI / 2, 0],
    positionOffset: [0, 0, 0],
    enabled: true,
    budget: { maxTriangles: 25000 },
    materialSlots: {},
    bounds: { width: 1.4804, height: 1.3999, depth: 3.3121 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  {
    ...defaults,
    id: 'vehicle_parked_delivery_van_01',
    label: 'Parked delivery-van body (issue #47 Wave 4, parked_truck placements)',
    category: 'vehicles',
    glbPath: 'assets/models/vehicles/parked_delivery_van_01.glb',
    fallbackKey: 'TruckMesh',
    // Model 1.8962 × 0.9149 × 0.8871, origin at its base. HEIGHT binds: at s = 2.2952 the body
    // fills the authored 2.1 ceiling and lands 4.3522 long × 2.0361 wide inside the 4.6 × 2.3
    // `parked_truck` envelope.
    scale: [2.2952, 2.2952, 2.2952],
    rotation: [0, Math.PI / 2, 0],
    positionOffset: [0, 0, 0],
    enabled: true,
    budget: { maxTriangles: 25000 },
    materialSlots: {},
    bounds: { width: 2.0361, height: 2.0999, depth: 4.3522 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  {
    ...defaults,
    id: 'vehicle_parked_box_truck_01',
    label: 'Parked box-truck body (issue #47 Wave 4, parked_truck placements)',
    category: 'vehicles',
    glbPath: 'assets/models/vehicles/parked_box_truck_01.glb',
    fallbackKey: 'TruckMesh',
    // Model 1.8984 × 0.9901 × 0.8573, origin at its base. HEIGHT binds: at s = 2.1208 the body
    // fills the authored 2.1 ceiling and lands 4.0261 long × 1.8182 wide.
    scale: [2.1208, 2.1208, 2.1208],
    rotation: [0, Math.PI / 2, 0],
    positionOffset: [0, 0, 0],
    enabled: true,
    budget: { maxTriangles: 25000 },
    materialSlots: {},
    bounds: { width: 1.8182, height: 2.0998, depth: 4.0261 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  // ---- Integration Wave 5: the approved police car on the LIVE police cruiser pool.
  // Wave 4 measured this body inside the parked-car envelope and rejected it as a PARKED prop,
  // because a parked cruiser implies police presence the live police system owns. The cruisers
  // in `PoliceUnits` ARE that presence and already draw the same procedural `CarMesh` the parked
  // props do, so the body lands on exactly what it depicts. Purely visual: police AI, routing,
  // avoidance boxes, dismount, dispatch caps and the flashing light bar are untouched.
  {
    ...defaults,
    id: 'vehicle_police_cruiser_01',
    label: 'Police cruiser body (Integration Wave 5, live police cruiser pool)',
    category: 'vehicles',
    glbPath: 'assets/models/vehicles/police_cruiser_01.glb',
    fallbackKey: 'CarMesh',
    // Model 1.8978 × 0.6045 × 0.7551, origin at its base. LENGTH binds: at s = 2.1076 the body is
    // 3.9998 long against the cruiser envelope's 4.0 (the `parked_car` table — the same CarMesh),
    // 1.274 tall against 1.4 and 1.5914 wide against 2.0. Computed by buildWave5.mjs from the bytes.
    scale: [2.1076, 2.1076, 2.1076],
    rotation: [0, Math.PI / 2, 0],
    positionOffset: [0, 0, 0],
    enabled: true,
    budget: { maxTriangles: 25000 },
    // One baked atlas: livery, glass, lights and tyres share a single texture — no recolorable slot.
    materialSlots: {},
    bounds: { width: 1.5914, height: 1.274, depth: 3.9998 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  // ---- Issue #47 Wave 4: ONE approved building body on ONE existing authored placement.
  // `building_gate_tower_02` is the UNLABELLED, east-door residential-scale tower in the
  // Downtown Gateway; the approved second apartment style is a balconied residential slab, so
  // no authored role, label or interaction is contradicted. Its position, the 8 × 14 × 8
  // authored box, the collider, the east door anchor, the district, streaming identity and the
  // occluder descriptor are all untouched; `BuildingMesh` stays the fallback.
  //
  // Measured local bbox 9.4642 × 22 × 9.4674, origin at the base. The intake's per-side facade
  // measurement puts 974 entrance-band vertices on the model's own +z elevation against
  // 434–531 on the other three, and the rendered cardinals show the single ground-floor door
  // there — so canonical facing is 'south' (measured, not assumed) and the authored EAST door
  // yaws the body by +π/2.
  //   s = floor(min(4 / 4.73375, 4 / 4.73215, 15 / 22) * 1e4) / 1e4 = 0.6818   (HEIGHT binds)
  // → model-local 6.4527 × 14.9996 × 6.4549; the +π/2 yaw swaps the two horizontal extents, so
  // the body renders 6.4549 wide × 6.4527 deep on the 8 × 8 lot.
  //
  // HEIGHT binds because the body is 22 m tall and `MAX_WORLD_RENDER_HEIGHT` is 15 (issue #46:
  // FollowCamera's eye sits at y = 18, so a taller body would contain the camera). The honest
  // cost, recorded rather than hidden: at 0.6818 the eight storeys read at a 1.875 m pitch, and
  // the body under-fills its 8 m lot by 0.77 m per side. Both are consequences of a camera
  // invariant the repo owns, not of this placement — the same trade `building_apartment_01`
  // already ships at 0.6.
  {
    ...defaults,
    id: 'building_gate_tower_02',
    label: 'Gateway residential tower (issue #47 Wave 4)',
    category: 'city',
    glbPath: 'assets/models/city/arch_apartment_02.glb',
    fallbackKey: 'BuildingMesh',
    scale: [0.6818, 0.6818, 0.6818],
    rotation: [0, Math.PI / 2, 0],
    positionOffset: [0, 0, 0],
    // One baked atlas (render, balconies, glazing and the roof plant room in a single texture) —
    // no recolorable slot is claimed, and the source colours ship as approved.
    materialSlots: {},
    // MODEL-LOCAL extents at this scale — the convention every other `city` entry uses (the yaw
    // swaps them in world space, as the derivation above spells out).
    bounds: { width: 6.4527, height: 14.9996, depth: 6.4549 },
    renderedTopY: 14.9996,
    enabled: true,
    budget: { maxTriangles: 60000 },
    attribution: 'Meshy AI — generated original asset (owner-approved 2026-08-31 sprint), texture-optimized in-repo',
    license: 'Meshy AI generated asset (meshy.ai terms)',
  },
  // NOTE (issue #27 H0): `human_gold_calibration_01` is intentionally NOT in this production manifest.
  // It is a not-yet-approved REVIEW asset kept outside public/ (dev-review-assets/) and loaded only
  // through the DEV review harness — see the note in characterManifest.ts. Not shipped in dist/.
]

export const ASSET_MANIFEST_BY_ID: ReadonlyMap<string, AssetManifestEntry> = new Map(
  ASSET_MANIFEST.map((e) => [e.id, e]),
)

const CATEGORIES: AssetCategory[] = ['city', 'vehicles', 'characters', 'props']

function isVec3(v: unknown): v is [number, number, number] {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n))
}

function isHexColor(v: unknown): boolean {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)
}

/** Returns a list of problems (empty = valid). Used by tests and dev tooling. */
export function validateManifest(entries: AssetManifestEntry[]): string[] {
  const errors: string[] = []
  const seen = new Set<string>()
  for (const e of entries) {
    const where = `entry "${e.id || '(missing id)'}"`
    if (!e.id) errors.push(`${where}: id is required`)
    if (seen.has(e.id)) errors.push(`${where}: duplicate id`)
    seen.add(e.id)
    if (!e.label) errors.push(`${where}: label is required`)
    if (!CATEGORIES.includes(e.category)) errors.push(`${where}: invalid category "${e.category}"`)
    if (!e.fallbackKey) errors.push(`${where}: fallbackKey is required`)
    if (e.glbPath !== null) {
      if (!e.glbPath.startsWith('assets/')) {
        errors.push(`${where}: glbPath must be relative to public/ and start with "assets/"`)
      }
      if (!e.glbPath.endsWith('.glb') && !e.glbPath.endsWith('.gltf')) {
        errors.push(`${where}: glbPath must point to a .glb or .gltf file`)
      }
    }
    if (e.enabled && !e.glbPath) errors.push(`${where}: enabled without a glbPath`)
    if (!isVec3(e.scale)) errors.push(`${where}: scale must be [x, y, z]`)
    if (!isVec3(e.rotation)) errors.push(`${where}: rotation must be [x, y, z]`)
    if (!isVec3(e.positionOffset)) errors.push(`${where}: positionOffset must be [x, y, z]`)
    // Issue #21 additive fields (all optional).
    if (e.budget) {
      if (e.budget.maxTriangles !== undefined && !(e.budget.maxTriangles > 0)) {
        errors.push(`${where}: budget.maxTriangles must be positive`)
      }
      if (e.budget.maxTexture !== undefined && !(e.budget.maxTexture > 0)) {
        errors.push(`${where}: budget.maxTexture must be positive`)
      }
    }
    if (e.materialSlots) {
      for (const [slot, names] of Object.entries(e.materialSlots)) {
        if (!Array.isArray(names) || names.length === 0 || names.some((n) => !n)) {
          errors.push(`${where}: materialSlots.${slot} must be a non-empty string[]`)
        }
      }
    }
    if (e.variants) {
      for (const [name, variant] of Object.entries(e.variants)) {
        for (const [slot, override] of Object.entries(variant)) {
          if (override.color !== undefined && !isHexColor(override.color)) {
            errors.push(`${where}: variant "${name}".${slot}.color must be #rrggbb`)
          }
          if (e.materialSlots && !(slot in e.materialSlots)) {
            errors.push(`${where}: variant "${name}" targets undeclared slot "${slot}"`)
          }
        }
      }
    }
    if (e.bounds && !(e.bounds.width > 0 && e.bounds.height > 0 && e.bounds.depth > 0)) {
      errors.push(`${where}: bounds must have positive width/height/depth`)
    }
    if (e.nightLight) {
      if (!isVec3(e.nightLight.position)) errors.push(`${where}: nightLight.position must be [x, y, z]`)
      if (!(e.nightLight.bulbRadius > 0)) errors.push(`${where}: nightLight.bulbRadius must be positive`)
    }
  }
  return errors
}
