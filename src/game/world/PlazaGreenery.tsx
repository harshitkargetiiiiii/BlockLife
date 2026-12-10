import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { PROPS } from './cityLayout'
import { PLAZA_PALETTE } from './plazaPalette'

/**
 * Central Plaza greenery: low shrubs planted in the plaza's three street planters, which shipped
 * as bare soil and read as drains at the gameplay camera. Purely visual — no collider (each sits
 * inside its planter's existing footprint), no occlusion participation, and it is authored for
 * exactly these placements rather than changing the planter prop everywhere.
 */
const PLAZA_PLANTER_IDS = ['prop_street_planter_01', 'prop_street_planter_02', 'prop_street_planter_03'] as const

export function PlazaGreenery() {
  const leaves = useRef<THREE.InstancedMesh>(null)
  const flowers = useRef<THREE.InstancedMesh>(null)
  const planters = useMemo(
    () =>
      PLAZA_PLANTER_IDS.flatMap((id) => {
        const prop = PROPS.find((p) => p.id === id)
        return prop ? [prop.position] : []
      }),
    [],
  )
  useLayoutEffect(() => {
    const leafMesh = leaves.current
    const flowerMesh = flowers.current
    if (!leafMesh || !flowerMesh) return
    const pose = new THREE.Object3D()
    const color = new THREE.Color()
    planters.forEach(([x, z], j) => {
      for (let i = 0; i < 3; i++) {
        const dx = (i - 1) * 0.37
        pose.position.set(x + dx, i === 1 ? 0.59 : 0.54, z + (i === 1 ? 0.045 : -0.025))
        pose.scale.set(0.255, i === 1 ? 0.235 : 0.195, 0.245)
        pose.rotation.y = i * 0.79 + j * 0.53
        pose.updateMatrix()
        leafMesh.setMatrixAt(j * 3 + i, pose.matrix)
        leafMesh.setColorAt(j * 3 + i, color.set(PLAZA_PALETTE.leaves[(i + j) % 3]))
        for (let k = 0; k < 2; k++) {
          pose.position.set(x + dx + (k ? 0.09 : -0.075), i === 1 ? 0.808 : 0.718, z + (k ? -0.02 : 0.095))
          pose.scale.setScalar(k ? 0.041 : 0.053)
          pose.updateMatrix()
          flowerMesh.setMatrixAt(j * 6 + i * 2 + k, pose.matrix)
        }
      }
    })
    leafMesh.instanceMatrix.needsUpdate = true
    if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true
    flowerMesh.instanceMatrix.needsUpdate = true
    leafMesh.computeBoundingSphere()
    flowerMesh.computeBoundingSphere()
  }, [planters])

  return (
    <group name="plaza-greenery">
      <instancedMesh ref={leaves} args={[undefined, undefined, planters.length * 3]} castShadow>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial roughness={0.9} flatShading />
      </instancedMesh>
      <instancedMesh ref={flowers} args={[undefined, undefined, planters.length * 6]}>
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color={PLAZA_PALETTE.bloom} roughness={0.85} flatShading />
      </instancedMesh>
    </group>
  )
}
