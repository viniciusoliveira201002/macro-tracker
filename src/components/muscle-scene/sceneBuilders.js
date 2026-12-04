import * as THREE from 'three'
import { MUSCLE_DATA } from '../../data/muscles.js'

const boneColor = 0xcbd5e1

function boneProfile() {
  return [
    new THREE.Vector2(0, -0.5),
    new THREE.Vector2(0.55, -0.47),
    new THREE.Vector2(0.75, -0.32),
    new THREE.Vector2(0.48, -0.12),
    new THREE.Vector2(0.42, 0.12),
    new THREE.Vector2(0.7, 0.34),
    new THREE.Vector2(0.52, 0.48),
    new THREE.Vector2(0, 0.5),
  ]
}

function makeBellyGeometry() {
  return new THREE.LatheGeometry([
    new THREE.Vector2(0, -0.5),
    new THREE.Vector2(0.32, -0.44),
    new THREE.Vector2(0.76, -0.24),
    new THREE.Vector2(1, 0),
    new THREE.Vector2(0.8, 0.25),
    new THREE.Vector2(0.36, 0.45),
    new THREE.Vector2(0, 0.5),
  ], 20)
}

function addBone(parent, start, end, radius, material) {
  const first = new THREE.Vector3(...start)
  const last = new THREE.Vector3(...end)
  const direction = last.clone().sub(first)
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(boneProfile(), 16), material)
  mesh.position.copy(first.add(last).multiplyScalar(0.5))
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize())
  mesh.scale.set(radius, direction.length(), radius)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function addCurve(parent, points, radius, material) {
  const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)))
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, radius, 8, false), material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function addEllipsoid(parent, position, scale, material) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), material)
  mesh.position.set(...position)
  mesh.scale.set(...scale)
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function createBoneMaterial() {
  return new THREE.MeshStandardMaterial({
    color: boneColor,
    roughness: 0.55,
    metalness: 0.03,
    transparent: true,
    opacity: 0.48,
  })
}

function addWholeBodyFrame(root) {
  const bones = new THREE.Group()
  root.add(bones)
  const boneMaterial = createBoneMaterial()
  const shellMaterial = new THREE.MeshStandardMaterial({
    color: 0x71717a,
    roughness: 0.8,
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
  })

  addEllipsoid(bones, [0, 3.42, 0], [0.31, 0.39, 0.29], shellMaterial)
  addEllipsoid(bones, [0, 2.26, 0], [0.72, 0.89, 0.37], shellMaterial)
  addEllipsoid(bones, [0, 1.24, 0], [0.55, 0.37, 0.31], shellMaterial)
  addCurve(bones, [[0, 3.02, 0], [0, 2.5, 0], [0, 1.8, 0], [0, 1.22, 0]], 0.045, boneMaterial)

  for (const side of [-1, 1]) {
    addBone(bones, [side * 0.73, 2.75, 0], [side * 0.91, 2.0, 0], 0.13, boneMaterial)
    addBone(bones, [side * 0.91, 2.0, 0], [side * 1.17, 1.2, 0], 0.1, boneMaterial)
    addBone(bones, [side * 0.32, 1.14, 0], [side * 0.36, -0.48, 0], 0.19, boneMaterial)
    addBone(bones, [side * 0.36, -0.48, 0], [side * 0.34, -1.42, 0], 0.12, boneMaterial)
    addCurve(bones, [[0, 2.7, 0.05], [side * 0.36, 2.68, 0.13], [side * 0.56, 2.45, 0.15], [0, 2.38, 0.15]], 0.018, boneMaterial)
    addCurve(bones, [[0, 2.45, 0.1], [side * 0.45, 2.4, 0.16], [side * 0.61, 2.18, 0.16], [0, 2.12, 0.15]], 0.018, boneMaterial)
  }
  return bones
}

function addWholeBodyMuscles(root) {
  const meshes = []
  const layers = {
    superficial: new THREE.Group(),
    profunda: new THREE.Group(),
  }
  root.add(layers.superficial, layers.profunda)
  const bellyGeometry = makeBellyGeometry()
  const tendonMaterial = new THREE.MeshStandardMaterial({
    color: 0xf1c7a5,
    roughness: 0.6,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  })

  for (const muscle of MUSCLE_DATA) {
    const targetLayer = layers[muscle.layer]
    for (const sign of [-1, 1]) {
      const mirror = ([x, y, z]) => [x * sign, y, z]
      const start = new THREE.Vector3(...mirror(muscle.start))
      const end = new THREE.Vector3(...mirror(muscle.end))
      const direction = end.clone().sub(start)
      const material = new THREE.MeshStandardMaterial({
        color: new THREE.Color(muscle.color),
        roughness: 0.63,
        metalness: 0.01,
        transparent: true,
        depthWrite: false,
      })
      const belly = new THREE.Mesh(bellyGeometry, material)
      belly.position.copy(start.clone().add(end).multiplyScalar(0.5))
      belly.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize())
      belly.scale.set(muscle.radius, direction.length(), muscle.radius)
      belly.castShadow = true
      belly.receiveShadow = true
      belly.userData = {
        muscleId: muscle.id,
        layer: muscle.layer,
        baseScale: belly.scale.clone(),
        isBelly: true,
      }
      targetLayer.add(belly)
      meshes.push(belly)

      const tendonLength = direction.length() * 0.18
      const unitDirection = direction.normalize()
      const originEnd = start.clone().add(unitDirection.clone().multiplyScalar(tendonLength))
      const insertionStart = end.clone().sub(unitDirection.clone().multiplyScalar(tendonLength))
      const origin = addCurve(
        targetLayer,
        [start.toArray(), originEnd.clone().lerp(start, 0.18).toArray(), originEnd.toArray()],
        0.018,
        tendonMaterial.clone()
      )
      const insertion = addCurve(
        targetLayer,
        [insertionStart.toArray(), insertionStart.clone().lerp(end, 0.82).toArray(), end.toArray()],
        0.018,
        tendonMaterial.clone()
      )
      for (const tendon of [origin, insertion]) {
        tendon.userData = { muscleId: muscle.id, layer: muscle.layer, isTendon: true }
        meshes.push(tendon)
      }
    }
  }
  return { meshes, layers }
}

function makeRegionalTransform(muscles) {
  const points = muscles.flatMap((muscle) => {
    const result = [muscle.start, muscle.end]
    if (muscle.side !== 'center') {
      result.push([-muscle.start[0], muscle.start[1], muscle.start[2]])
      result.push([-muscle.end[0], muscle.end[1], muscle.end[2]])
    }
    return result
  })
  const min = [0, 1, 2].map((axis) => Math.min(...points.map((point) => point[axis])))
  const max = [0, 1, 2].map((axis) => Math.max(...points.map((point) => point[axis])))
  const center = min.map((value, axis) => (value + max[axis]) / 2)
  const extent = Math.max(...min.map((value, axis) => max[axis] - value))
  const scale = 2.8 / Math.max(extent, 0.5)
  return {
    scale,
    point: (point) => point.map((value, axis) => (value - center[axis]) * scale),
  }
}

const regionalBoneRecipes = {
  chest: {
    segments: [
      [[0, 1.82, 0], [0, 2.76, 0], 0.035],
      [[0, 2.72, 0], [0.72, 2.7, 0], 0.045],
      [[0, 2.72, 0], [-0.72, 2.7, 0], 0.045],
    ],
    curves: [
      [[0, 2.4, 0.02], [0.38, 2.46, 0.12], [0.58, 2.24, 0.15], [0, 2.16, 0.15]],
      [[0, 2.16, 0.02], [0.38, 2.2, 0.12], [0.56, 1.98, 0.12], [0, 1.9, 0.12]],
      [[0, 1.94, 0.02], [-0.38, 1.98, 0.12], [-0.56, 1.78, 0.12], [0, 1.72, 0.1]],
    ],
  },
  back: {
    segments: [
      [[0, 1.08, -0.08], [0, 2.98, -0.08], 0.04],
      [[0.08, 2.76, -0.12], [0.64, 2.5, -0.06], 0.045],
      [[-0.08, 2.76, -0.12], [-0.64, 2.5, -0.06], 0.045],
    ],
    curves: [
      [[0, 2.72, -0.02], [0.44, 2.82, -0.1], [0.66, 2.38, -0.08], [0, 2.22, -0.04]],
      [[0, 2.28, -0.02], [-0.42, 2.4, -0.08], [-0.62, 1.9, -0.08], [0, 1.65, -0.04]],
    ],
  },
  shoulder: {
    segments: [
      [[0, 2.2, 0], [0, 2.98, 0], 0.13],
      [[-0.12, 2.88, 0], [-0.62, 2.66, 0], 0.045],
      [[0.12, 2.88, 0], [0.62, 2.66, 0], 0.045],
    ],
    curves: [
      [[-0.15, 2.78, -0.08], [-0.58, 2.7, -0.14], [-0.62, 2.28, -0.1]],
      [[0.15, 2.78, -0.08], [0.58, 2.7, -0.14], [0.62, 2.28, -0.1]],
    ],
  },
  arm: {
    segments: [
      [[0.88, 2.74, 0], [1.01, 1.77, 0], 0.14],
      [[1.01, 1.77, 0], [1.2, 1.0, 0], 0.09],
      [[0.9, 1.77, 0], [1.08, 1.0, 0], 0.075],
    ],
    curves: [],
  },
  leg: {
    segments: [
      [[0.32, 1.0, 0], [0.36, -0.56, 0], 0.18],
      [[0.36, -0.56, 0], [0.34, -1.42, 0], 0.12],
      [[0.34, -1.42, 0], [0.34, -1.56, 0], 0.07],
    ],
    curves: [
      [[-0.15, 1.08, -0.12], [0, 1.14, -0.14], [0.15, 1.08, -0.12]],
    ],
  },
  pelvis: {
    segments: [
      [[-0.52, 1.44, 0], [0.52, 1.44, 0], 0.07],
      [[-0.52, 1.44, 0], [-0.28, 0.92, 0], 0.11],
      [[0.52, 1.44, 0], [0.28, 0.92, 0], 0.11],
      [[-0.3, 0.92, 0], [0.3, 0.92, 0], 0.07],
    ],
    curves: [],
  },
  abdomen: {
    segments: [
      [[0, 1.15, -0.05], [0, 2.72, -0.05], 0.04],
      [[0, 2.65, 0], [0, 1.44, 0], 0.035],
    ],
    curves: [
      [[0, 2.5, 0.03], [0.36, 2.56, 0.1], [0.54, 2.34, 0.1], [0, 2.28, 0.08]],
      [[0, 2.18, 0.03], [-0.35, 2.22, 0.1], [-0.52, 2.0, 0.1], [0, 1.94, 0.08]],
    ],
  },
  neck: {
    segments: [
      [[0, 3.17, 0], [0, 2.79, 0], 0.08],
      [[0, 3.1, -0.08], [0.04, 2.82, -0.08], 0.05],
    ],
    curves: [
      [[-0.12, 3.12, 0.08], [0, 2.98, 0.1], [0.15, 2.84, 0.08]],
      [[0.12, 3.12, 0.08], [0, 2.98, 0.1], [-0.15, 2.84, 0.08]],
    ],
  },
  forearm: {
    segments: [
      [[1.01, 1.76, 0], [1.2, 1.04, 0], 0.12],
      [[0.97, 1.74, 0], [1.08, 1.01, 0], 0.06],
      [[1.05, 1.74, 0], [1.24, 1.01, 0], 0.055],
    ],
    curves: [],
  },
}

const boneRecipeByRegion = {
  peito: 'chest',
  costas: 'back',
  ombros: 'shoulder',
  biceps: 'arm',
  triceps: 'arm',
  quadriceps: 'leg',
  posterior_coxa: 'leg',
  gluteos: 'pelvis',
  panturrilhas: 'leg',
  abdomen: 'abdomen',
  pescoco: 'neck',
  antebraco: 'forearm',
}

function addRegionalBones(root, recipeKey, transform) {
  const recipe = regionalBoneRecipes[recipeKey]
  const group = new THREE.Group()
  const material = createBoneMaterial()
  root.add(group)
  for (const [start, end, radius] of recipe.segments) {
    addBone(group, transform.point(start), transform.point(end), radius * transform.scale, material)
  }
  for (const points of recipe.curves) {
    addCurve(
      group,
      points.map(transform.point),
      0.018 * transform.scale,
      material
    )
  }
  return group
}

export function buildWholeBodyScene(wholeBodyHelpers) {
  const root = new THREE.Group()
  if (wholeBodyHelpers) {
    const bones = wholeBodyHelpers.addBodyFrame(root)
    const { meshes } = wholeBodyHelpers.buildMuscles(root)
    return {
      root,
      bones,
      layers: null,
      muscleMeshes: meshes,
      initialCameraPosition: new THREE.Vector3(0, 0.95, 9.2),
      initialTarget: new THREE.Vector3(0, 0.95, 0),
    }
  }

  const bones = addWholeBodyFrame(root)
  const { meshes, layers } = addWholeBodyMuscles(root)
  return {
    root,
    bones,
    layers,
    muscleMeshes: meshes,
    initialCameraPosition: new THREE.Vector3(0, 0.95, 9.2),
    initialTarget: new THREE.Vector3(0, 0.95, 0),
  }
}

export function buildRegionalScene(regionKey) {
  const muscles = MUSCLE_DATA.filter((muscle) => muscle.regionKey === regionKey)
  const transform = makeRegionalTransform(muscles)
  const root = new THREE.Group()
  const bones = addRegionalBones(root, boneRecipeByRegion[regionKey], transform)
  const layers = {
    superficial: new THREE.Group(),
    profunda: new THREE.Group(),
  }
  root.add(layers.superficial, layers.profunda)
  const meshes = []
  const bellyGeometry = makeBellyGeometry()

  for (const muscle of muscles) {
    for (const sign of [-1, 1]) {
      const mirror = (point) => transform.point([point[0] * sign, point[1], point[2]])
      const start = new THREE.Vector3(...mirror(muscle.start))
      const end = new THREE.Vector3(...mirror(muscle.end))
      const direction = end.clone().sub(start)
      const material = new THREE.MeshStandardMaterial({
        color: new THREE.Color(muscle.color),
        roughness: 0.58,
        transparent: true,
        depthWrite: false,
      })
      const belly = new THREE.Mesh(bellyGeometry, material)
      belly.position.copy(start.clone().add(end).multiplyScalar(0.5))
      belly.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize())
      belly.scale.set(muscle.radius * transform.scale, direction.length(), muscle.radius * transform.scale)
      belly.castShadow = true
      belly.receiveShadow = true
      belly.userData = {
        muscleId: muscle.id,
        layer: muscle.layer,
        baseScale: belly.scale.clone(),
        isBelly: true,
      }
      layers[muscle.layer].add(belly)
      meshes.push(belly)

      const tendonMaterial = new THREE.MeshStandardMaterial({
        color: 0xf1c7a5,
        roughness: 0.6,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      })
      const unitDirection = direction.clone().normalize()
      const tendonLength = direction.length() * 0.18
      const originEnd = start.clone().add(unitDirection.clone().multiplyScalar(tendonLength))
      const insertionStart = end.clone().sub(unitDirection.clone().multiplyScalar(tendonLength))
      for (const points of [
        [start.toArray(), originEnd.clone().lerp(start, 0.18).toArray(), originEnd.toArray()],
        [insertionStart.toArray(), insertionStart.clone().lerp(end, 0.82).toArray(), end.toArray()],
      ]) {
        const tendon = addCurve(
          layers[muscle.layer],
          points,
          0.018 * transform.scale,
          tendonMaterial.clone()
        )
        tendon.userData = { muscleId: muscle.id, layer: muscle.layer, isTendon: true }
        meshes.push(tendon)
      }
    }
  }

  return {
    root,
    bones,
    layers,
    muscleMeshes: meshes,
    initialCameraPosition: new THREE.Vector3(0, 0, 4.8),
    initialTarget: new THREE.Vector3(0, 0, 0),
  }
}

export function disposeSceneObject(root) {
  const geometries = new Set()
  const materials = new Set()
  root.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry)
    if (object.material) {
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        materials.add(material)
      }
    }
  })
  for (const geometry of geometries) geometry.dispose()
  for (const material of materials) material.dispose()
}
