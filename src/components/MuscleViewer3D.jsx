import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { Activity, Eye, EyeOff, Search } from 'lucide-react'
import { MUSCLE_DATA, muscleLayers } from '../data/muscles'
import { getRegionForMuscle, REGION_OPTIONS, REGION_REGISTRY } from './muscle-scene/regionRegistry'
import { disposeSceneObject } from './muscle-scene/sceneBuilders'

const boneColor = 0xcbd5e1
const highlightedColor = 0x34d399
const cameraPresets = {
  anterior: new THREE.Vector3(0, 0.95, 9.2),
  posterior: new THREE.Vector3(0, 0.95, -9.2),
  lateral: new THREE.Vector3(9.2, 0.95, 0),
}

function makeBoneProfile() {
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

function addBone(parent, start, end, radius, material) {
  const startPoint = new THREE.Vector3(...start)
  const endPoint = new THREE.Vector3(...end)
  const direction = endPoint.clone().sub(startPoint)
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(makeBoneProfile(), 16), material)
  mesh.position.copy(startPoint.add(endPoint).multiplyScalar(0.5))
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize())
  mesh.scale.set(radius, direction.length(), radius)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
}

function addCurve(parent, points, radius, material) {
  const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)))
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, radius, 8, false), material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function addBodyFrame(scene) {
  const bones = new THREE.Group()
  scene.add(bones)
  const boneMaterial = new THREE.MeshStandardMaterial({
    color: boneColor,
    roughness: 0.55,
    metalness: 0.03,
    transparent: true,
    opacity: 0.48,
  })
  const shellMaterial = new THREE.MeshStandardMaterial({
    color: 0x71717a,
    roughness: 0.8,
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
  })

  const addShell = (position, scale) => {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), shellMaterial)
    shell.position.set(...position)
    shell.scale.set(...scale)
    shell.receiveShadow = true
    bones.add(shell)
  }

  addShell([0, 3.42, 0], [0.31, 0.39, 0.29])
  addShell([0, 2.26, 0], [0.72, 0.89, 0.37])
  addShell([0, 1.24, 0], [0.55, 0.37, 0.31])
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

function createBellyGeometry() {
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

function buildMuscles(scene) {
  const group = new THREE.Group()
  scene.add(group)
  const meshes = []
  const bellyGeometry = createBellyGeometry()
  const tendonMaterial = new THREE.MeshStandardMaterial({
    color: 0xf1c7a5,
    roughness: 0.6,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  })

  for (const muscle of MUSCLE_DATA) {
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
        side: muscle.side,
        layer: muscle.layer,
        baseScale: belly.scale.clone(),
        isBelly: true,
      }
      group.add(belly)
      meshes.push(belly)

      const tendonLength = direction.length() * 0.18
      const unitDirection = direction.normalize()
      const originEnd = start.clone().add(unitDirection.clone().multiplyScalar(tendonLength))
      const insertionStart = end.clone().sub(unitDirection.clone().multiplyScalar(tendonLength))
      const origin = addCurve(group, [start.toArray(), originEnd.clone().lerp(start, 0.18).toArray(), originEnd.toArray()], 0.018, tendonMaterial.clone())
      const insertion = addCurve(group, [insertionStart.toArray(), insertionStart.clone().lerp(end, 0.82).toArray(), end.toArray()], 0.018, tendonMaterial.clone())
      for (const tendon of [origin, insertion]) {
        tendon.userData = { muscleId: muscle.id, side: muscle.side, layer: muscle.layer, isTendon: true }
        meshes.push(tendon)
      }
    }
  }

  return { group, meshes }
}

export default function MuscleViewer3D({ summary, selectedSubgroup, onSelect }) {
  const mountRef = useRef(null)
  const modelRef = useRef(null)
  const onSelectRef = useRef(onSelect)
  const previousSubgroupRef = useRef(selectedSubgroup)
  const uiRef = useRef(null)
  const [activeId, setActiveId] = useState(selectedSubgroup || MUSCLE_DATA[0].id)
  const [query, setQuery] = useState('')
  const [groupFilter, setGroupFilter] = useState('Todos')
  const [layerFilter, setLayerFilter] = useState('Todos')
  const [opacity, setOpacity] = useState(0.88)
  const [activeTab, setActiveTab] = useState('anatomia')
  const [isolate, setIsolate] = useState(false)
  const [contracting, setContracting] = useState(false)
  const [viewerError, setViewerError] = useState('')
  const [hovered, setHovered] = useState(null)
  const [view, setView] = useState('anterior')
  const [regionKey, setRegionKey] = useState('whole')
  const activeIdFromParent = selectedSubgroup || activeId
  const selectedMuscle = MUSCLE_DATA.find((muscle) => muscle.id === activeIdFromParent) || MUSCLE_DATA[0]
  const groups = useMemo(() => ['Todos', ...new Set(MUSCLE_DATA.map((muscle) => muscle.group))], [])
  const filteredMuscles = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('pt-BR')
    return MUSCLE_DATA.filter((muscle) => {
      const matchesQuery = !normalizedQuery || muscle.name.toLocaleLowerCase('pt-BR').includes(normalizedQuery)
      const matchesGroup = groupFilter === 'Todos' || muscle.group === groupFilter
      const matchesLayer = layerFilter === 'Todos' || muscle.layer === layerFilter.toLocaleLowerCase('pt-BR')
      return matchesQuery && matchesGroup && matchesLayer
    })
  }, [groupFilter, layerFilter, query])
  const selectedSummary = summary.muscles
    .flatMap((muscle) => muscle.subgroups)
    .find((subgroup) => subgroup.key === selectedMuscle.id)

  useEffect(() => {
    onSelectRef.current = onSelect
    uiRef.current = {
      activeId: activeIdFromParent,
      opacity,
      isolate,
      contracting,
      visibleIds: new Set(filteredMuscles.map((muscle) => muscle.id)),
    }
  }, [activeIdFromParent, contracting, filteredMuscles, isolate, onSelect, opacity])

  useEffect(() => {
    if (previousSubgroupRef.current === selectedSubgroup) return
    previousSubgroupRef.current = selectedSubgroup

    const muscle = MUSCLE_DATA.find((item) => item.id === selectedSubgroup)
    if (!muscle || muscle.regionKey === regionKey) return

    setRegionKey(muscle.regionKey)
    setGroupFilter(muscle.group)
    setLayerFilter('Todos')
    setQuery('')
  }, [regionKey, selectedSubgroup])

  useEffect(() => {
    const model = modelRef.current
    if (!model || model.regionKey === regionKey) return
    try {
      model.loadRegion(regionKey)
      setViewerError('')
    } catch (error) {
      setViewerError(`Não foi possível abrir a região: ${error.message}`)
      return
    }
    setView('anterior')
    setHovered(null)
  }, [regionKey])

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return undefined

    let renderer
    let controls
    let resizeObserver
    let frameId
    let pointerDown
    let regionScene
    let previousHoveredId = ''
    const scene = new THREE.Scene()
    scene.fog = new THREE.Fog(0x09090b, 12, 24)
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60)
    camera.position.copy(cameraPresets.anterior)
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    const cameraGoal = cameraPresets.anterior.clone()
    const targetGoal = new THREE.Vector3(0, 0.95, 0)
    const materials = {
      ambient: new THREE.AmbientLight(0xffffff, 1.05),
      key: new THREE.DirectionalLight(0xfff1dc, 2.8),
      fill: new THREE.DirectionalLight(0x9ca3af, 1.3),
      rim: new THREE.PointLight(0x34d399, 12, 12),
    }

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      renderer.setSize(mount.clientWidth, mount.clientHeight)
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFShadowMap
      mount.appendChild(renderer.domElement)

      materials.key.position.set(-4, 7, 6)
      materials.key.castShadow = true
      materials.fill.position.set(5, 1, 4)
      materials.rim.position.set(2, 3, -4)
      scene.add(materials.ambient, materials.key, materials.fill, materials.rim)

      controls = new OrbitControls(camera, renderer.domElement)
      controls.enableDamping = true
      controls.dampingFactor = 0.075
      controls.enablePan = false
      controls.minDistance = 6.5
      controls.maxDistance = 14
      controls.target.set(0, 0.95, 0)

      const loadRegion = (key) => {
        const descriptor = REGION_REGISTRY[key] || REGION_REGISTRY.whole
        const nextScene = descriptor.key === 'whole'
          ? descriptor.builder({ addBodyFrame, buildMuscles })
          : descriptor.builder()
        const previousScene = regionScene
        regionScene = nextScene
        scene.add(regionScene.root)
        if (previousScene) {
          scene.remove(previousScene.root)
          disposeSceneObject(previousScene.root)
        }
        cameraGoal.copy(regionScene.initialCameraPosition)
        targetGoal.copy(regionScene.initialTarget)
        controls.target.copy(regionScene.initialTarget)
        controls.minDistance = descriptor.key === 'whole' ? 6.5 : 2.2
        controls.maxDistance = descriptor.key === 'whole' ? 14 : 9
        if (modelRef.current) {
          modelRef.current.regionScene = regionScene
          modelRef.current.regionKey = descriptor.key
        }
      }

      loadRegion('whole')

      const render = (time) => {
        const ui = uiRef.current
        if (ui) {
          const selectedData = MUSCLE_DATA.find((muscle) => muscle.id === ui.activeId)
          const deepSelected = selectedData?.layer === 'profunda'
          for (const mesh of regionScene.muscleMeshes) {
            const data = MUSCLE_DATA.find((muscle) => muscle.id === mesh.userData.muscleId)
            const isSelected = mesh.userData.muscleId === ui.activeId
            const isHovered = mesh.userData.muscleId === previousHoveredId
            const hiddenByFilter = !ui.visibleIds.has(mesh.userData.muscleId)
            mesh.visible = !hiddenByFilter && (!ui.isolate || isSelected)
            const opacityForLayer = deepSelected && mesh.userData.layer === 'superficial'
              ? Math.min(ui.opacity, 0.15)
              : ui.opacity
            mesh.material.transparent = opacityForLayer < 1
            mesh.material.opacity = mesh.userData.isTendon
              ? Math.min(opacityForLayer + 0.05, 0.82)
              : opacityForLayer
            if (mesh.material.emissive) {
              const isWarm = data && (isSelected || isHovered)
              mesh.material.emissive.set(isWarm ? highlightedColor : 0x000000)
              mesh.material.emissiveIntensity = isHovered ? 0.8 : isSelected ? 0.38 : 0
            }
            if (mesh.userData.isBelly) {
              const contraction = ui.contracting && isSelected
                ? 1 + Math.sin(time * 0.006) * 0.12
                : 1
              mesh.scale.set(
                mesh.userData.baseScale.x / Math.sqrt(contraction),
                mesh.userData.baseScale.y * contraction,
                mesh.userData.baseScale.z / Math.sqrt(contraction)
              )
            }
          }
        }

        camera.position.lerp(cameraGoal, 0.075)
        controls.target.lerp(targetGoal, 0.075)
        controls.update()
        renderer.render(scene, camera)
        frameId = window.requestAnimationFrame(render)
      }
      render(0)

      resizeObserver = new ResizeObserver(() => {
        if (!mount.clientWidth || !mount.clientHeight) return
        camera.aspect = mount.clientWidth / mount.clientHeight
        camera.updateProjectionMatrix()
        renderer.setSize(mount.clientWidth, mount.clientHeight)
      })
      resizeObserver.observe(mount)
      modelRef.current = {
        camera,
        raycaster,
        pointer,
        regionScene,
        regionKey: 'whole',
        loadRegion,
        cameraGoal,
        targetGoal,
        controls,
      }
    } catch (error) {
      setViewerError(`Não foi possível iniciar o modelo anatômico: ${error.message}`)
    }

    function updatePointer(event) {
      if (!renderer || !regionScene) return null
      const bounds = renderer.domElement.getBoundingClientRect()
      pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1
      pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObjects(regionScene.muscleMeshes, false)
      const hit = hits.find((intersection) => intersection.object.visible && intersection.object.userData.muscleId)
      const muscleId = hit?.object.userData.muscleId || ''
      if (muscleId !== previousHoveredId) {
        previousHoveredId = muscleId
        setHovered(muscleId ? { id: muscleId, x: event.clientX, y: event.clientY } : null)
      } else if (muscleId) {
        setHovered((current) => current ? { ...current, x: event.clientX, y: event.clientY } : current)
      }
      return hit
    }

    function handlePointerMove(event) {
      updatePointer(event)
    }

    function handlePointerDown(event) {
      pointerDown = { x: event.clientX, y: event.clientY }
    }

    function handlePointerUp(event) {
      if (!pointerDown) return
      const moved = Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y)
      pointerDown = null
      if (moved > 5) return
      const hit = updatePointer(event)
      const id = hit?.object.userData.muscleId
      if (id) {
        setActiveId(id)
        onSelectRef.current?.(id)
        if (modelRef.current?.regionKey === 'whole') {
          const muscle = MUSCLE_DATA.find((item) => item.id === id)
          const nextRegion = getRegionForMuscle(muscle)
          setGroupFilter(muscle.group)
          setLayerFilter('Todos')
          setQuery('')
          setRegionKey(nextRegion.key)
        }
      }
    }

    function handlePointerLeave() {
      previousHoveredId = ''
      setHovered(null)
    }

    if (renderer && regionScene) {
      renderer.domElement.addEventListener('pointermove', handlePointerMove)
      renderer.domElement.addEventListener('pointerdown', handlePointerDown)
      renderer.domElement.addEventListener('pointerup', handlePointerUp)
      renderer.domElement.addEventListener('pointerleave', handlePointerLeave)
    }

    return () => {
      window.cancelAnimationFrame(frameId)
      resizeObserver?.disconnect()
      controls?.dispose()
      if (renderer) {
        renderer.domElement.removeEventListener('pointermove', handlePointerMove)
        renderer.domElement.removeEventListener('pointerdown', handlePointerDown)
        renderer.domElement.removeEventListener('pointerup', handlePointerUp)
        renderer.domElement.removeEventListener('pointerleave', handlePointerLeave)
        renderer.dispose()
        if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement)
      }
      disposeSceneObject(scene)
      modelRef.current = null
    }
  }, [])

  function chooseMuscle(id) {
    setActiveId(id)
    onSelect?.(id)
  }

  function chooseRegion(key) {
    const region = REGION_REGISTRY[key] || REGION_REGISTRY.whole
    setRegionKey(region.key)
    setGroupFilter(region.key === 'whole' ? 'Todos' : region.label)
    setLayerFilter('Todos')
    setQuery('')
    const firstMuscle = MUSCLE_DATA.find((muscle) => muscle.regionKey === region.key)
    if (firstMuscle) chooseMuscle(firstMuscle.id)
  }

  function setCameraView(nextView) {
    const model = modelRef.current
    if (!model) return
    const target = model.regionScene.initialTarget
    const distance = regionKey === 'whole' ? 9.2 : 4.8
    const nextPosition = nextView === 'reset'
      ? model.regionScene.initialCameraPosition
      : nextView === 'posterior'
        ? new THREE.Vector3(0, target.y, -distance)
        : nextView === 'lateral'
          ? new THREE.Vector3(distance, target.y, 0)
          : new THREE.Vector3(0, target.y, distance)
    model.cameraGoal.copy(nextPosition)
    model.targetGoal.copy(target)
    model.controls.enabled = true
    setView(nextView === 'reset' ? 'anterior' : nextView)
  }

  const tabClass = (tab) => `px-3 py-2 text-sm border-b-2 ${
    activeTab === tab
      ? 'border-emerald-400 text-emerald-300'
      : 'border-transparent text-zinc-500 hover:text-zinc-200'
  }`

  return (
    <section className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-zinc-800">
        <div>
          <h3 className="font-semibold">Atlas muscular 3D</h3>
          <p className="text-xs text-zinc-500 mt-1">Arraste para orbitar · roda para zoom · clique em um músculo</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-zinc-500">
            Região
            <select
              value={regionKey}
              onChange={(event) => chooseRegion(event.target.value)}
              className="bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-200"
            >
              {REGION_OPTIONS.map((region) => (
                <option key={region.key} value={region.key}>{region.label}</option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            {[
              ['anterior', 'Vista anterior'],
              ['posterior', 'Vista posterior'],
              ['lateral', 'Lateral'],
              ['reset', 'Resetar'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCameraView(key)}
                className={`text-xs px-3 py-2 rounded-lg border ${
                  view === key
                    ? 'border-emerald-700 bg-emerald-950/50 text-emerald-300'
                    : 'border-zinc-700 bg-zinc-950 text-zinc-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-[250px_minmax(340px,1fr)_300px]">
        <aside className="p-4 border-b xl:border-b-0 xl:border-r border-zinc-800 space-y-4">
          <label className="block relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-zinc-500" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar músculo"
              className="w-full pl-9 pr-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-zinc-500">Grupo</span>
            <select
              value={groupFilter}
              onChange={(event) => setGroupFilter(event.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
            >
              {groups.map((group) => <option key={group} value={group}>{group}</option>)}
            </select>
          </label>
          <div className="space-y-2">
            <p className="text-xs text-zinc-500">Camada</p>
            <div className="flex flex-wrap gap-1.5">
              {muscleLayers.map((layer) => (
                <button
                  key={layer}
                  type="button"
                  onClick={() => setLayerFilter(layer)}
                  className={`text-xs px-2.5 py-1.5 rounded-lg border ${
                    layerFilter === layer
                      ? 'border-emerald-700 bg-emerald-950/50 text-emerald-300'
                      : 'border-zinc-800 text-zinc-500 hover:text-zinc-200'
                  }`}
                >
                  {layer}
                </button>
              ))}
            </div>
          </div>
          <label className="block space-y-2">
            <span className="flex items-center justify-between text-xs text-zinc-400">
              <span>Opacidade / dissecação</span>
              <span>{Math.round(opacity * 100)}%</span>
            </span>
            <input
              type="range"
              min="0.15"
              max="1"
              step="0.05"
              value={opacity}
              onChange={(event) => setOpacity(Number(event.target.value))}
              className="w-full accent-emerald-500"
            />
          </label>

          <div className="max-h-[320px] overflow-y-auto space-y-1 pr-1">
            <p className="text-xs text-zinc-500 pb-1">{filteredMuscles.length} músculos/regiões</p>
            {filteredMuscles.map((muscle) => (
              <button
                key={muscle.id}
                type="button"
                onClick={() => chooseMuscle(muscle.id)}
                className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm ${
                  activeIdFromParent === muscle.id
                    ? 'bg-emerald-950/50 text-emerald-200'
                    : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
                }`}
              >
                <span className="truncate">{muscle.name}</span>
                <span className="shrink-0 text-[10px] uppercase text-zinc-600">
                  {muscle.layer === 'profunda' ? 'Prof.' : 'Sup.'}
                </span>
              </button>
            ))}
            {filteredMuscles.length === 0 && (
              <p className="py-4 text-xs text-zinc-500">Nenhum resultado para estes filtros.</p>
            )}
          </div>
        </aside>

        <div className="relative min-h-[560px] bg-[radial-gradient(ellipse_at_center,_rgba(39,39,42,.8),_rgba(9,9,11,.96)_70%)]">
          <div ref={mountRef} className="absolute inset-0 touch-none" aria-label="Cena anatômica 3D interativa" />
          {hovered && (
            <div
              className="pointer-events-none fixed z-50 rounded-lg border border-emerald-800 bg-zinc-950/95 px-3 py-2 text-xs text-emerald-200 shadow-xl"
              style={{ left: hovered.x + 14, top: hovered.y + 14 }}
            >
              {MUSCLE_DATA.find((muscle) => muscle.id === hovered.id)?.name}
            </div>
          )}
          <div className="absolute left-3 top-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setIsolate((value) => !value)}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950/85 px-3 py-2 text-xs text-zinc-200"
            >
              {isolate ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {isolate ? 'Mostrar todos' : 'Isolar músculo'}
            </button>
            <button
              type="button"
              onClick={() => setContracting((value) => !value)}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs ${
                contracting
                  ? 'border-emerald-700 bg-emerald-950/85 text-emerald-200'
                  : 'border-zinc-700 bg-zinc-950/85 text-zinc-200'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              {contracting ? 'Parar contração' : 'Simular contração'}
            </button>
          </div>
          <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            <span className="rounded-lg bg-zinc-950/75 px-2.5 py-1.5 text-[11px] text-zinc-500">
              Modelo didático procedural; não representa diagnóstico anatômico
            </span>
            <span className="rounded-lg bg-zinc-950/75 px-2.5 py-1.5 text-[11px] text-zinc-500">
              {view === 'anterior' ? 'Anterior' : view === 'posterior' ? 'Posterior' : 'Lateral'}
            </span>
          </div>
          {viewerError && (
            <p role="alert" className="absolute bottom-12 left-3 right-3 rounded-lg bg-rose-950/90 p-3 text-xs text-rose-200">
              {viewerError}
            </p>
          )}
        </div>

        <aside className="border-t xl:border-t-0 xl:border-l border-zinc-800">
          <div className="p-4 border-b border-zinc-800">
            <p className="text-xs text-zinc-500">{selectedMuscle.group} · {selectedMuscle.layer}</p>
            <h4 className="text-lg font-semibold mt-1">{selectedMuscle.name}</h4>
            <div className="mt-3 flex gap-1 border-b border-zinc-800">
              <button type="button" className={tabClass('anatomia')} onClick={() => setActiveTab('anatomia')}>
                Anatomia
              </button>
              <button type="button" className={tabClass('treino')} onClick={() => setActiveTab('treino')}>
                Treino & volume
              </button>
            </div>
          </div>

          <div className="p-4 max-h-[520px] overflow-y-auto space-y-4">
            {activeTab === 'anatomia' ? (
              <>
                <Detail title="Função" value={selectedMuscle.anatomy.function} />
                <Detail title="Origem" value={selectedMuscle.anatomy.origin} />
                <Detail title="Inserção" value={selectedMuscle.anatomy.insertion} />
                <Detail title="Inervação" value={selectedMuscle.anatomy.innervation} />
              </>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <Metric label="Séries feitas" value={selectedSummary?.sets ?? 0} />
                  <Metric label="Meta configurada" value={selectedSummary?.target || '—'} />
                  <Metric label="Repetições" value={selectedMuscle.training.reps} />
                  <Metric label="Camada" value={selectedMuscle.layer} />
                </div>
                <Detail
                  title="Faixa semanal de referência para hipertrofia"
                  value={selectedMuscle.training.weeklySetsRange}
                />
                <div>
                  <h5 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Exercícios principais</h5>
                  <ol className="mt-2 list-decimal list-inside space-y-1.5 text-sm text-zinc-300">
                    {selectedMuscle.training.exercises.map((exercise) => <li key={exercise}>{exercise}</li>)}
                  </ol>
                </div>
                <Detail title="Recuperação" value={selectedMuscle.training.recovery} />
                <p className="text-[11px] text-zinc-600">
                  Volume semanal exibido como referência geral; ajuste à sua recuperação e experiência.
                </p>
              </>
            )}
          </div>
        </aside>
      </div>
    </section>
  )
}

function Detail({ title, value }) {
  return (
    <div>
      <h5 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">{title}</h5>
      <p className="text-sm leading-relaxed text-zinc-300 mt-1">{value}</p>
    </div>
  )
}

function Metric({ label, value }) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2.5">
      <p className="text-[10px] text-zinc-500">{label}</p>
      <p className="text-sm font-semibold text-zinc-200 mt-1">{value}</p>
    </div>
  )
}
