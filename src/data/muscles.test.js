import assert from 'node:assert/strict'
import test from 'node:test'
import { muscleGroups, muscleSubgroups } from '../utils/training.js'
import { MUSCLE_DATA } from './muscles.js'
import { REGION_OPTIONS, REGION_REGISTRY } from '../components/muscle-scene/regionRegistry.js'
import { disposeSceneObject } from '../components/muscle-scene/sceneBuilders.js'

test('provides complete anatomy and training details for every tracked subgroup', () => {
  const expectedIds = Object.values(muscleSubgroups).flat().map(({ key }) => key).sort()
  const actualIds = MUSCLE_DATA.map(({ id }) => id).sort()

  assert.deepEqual(actualIds, expectedIds)
  assert.equal(new Set(actualIds).size, actualIds.length)

  for (const muscle of MUSCLE_DATA) {
    assert.ok(muscle.name)
    assert.ok(muscle.group)
    assert.ok(['superficial', 'profunda'].includes(muscle.layer))
    assert.ok(muscle.color.startsWith('#'))
    assert.ok(muscle.anatomy.function)
    assert.ok(muscle.anatomy.origin)
    assert.ok(muscle.anatomy.insertion)
    assert.ok(muscle.anatomy.innervation)
    assert.equal(muscle.training.exercises.length, 3)
    assert.match(muscle.training.weeklySetsRange, /^\d+–\d+ séries/)
    assert.ok(muscle.training.reps)
    assert.ok(muscle.training.recovery)
    assert.ok(muscleGroups.some(({ label }) => label === muscle.group))
    assert.ok(REGION_REGISTRY[muscle.regionKey])
  }
})

test('registers a whole-body scene and a dedicated builder for every muscle group', () => {
  const expectedRegions = [
    'whole',
    'peito',
    'costas',
    'ombros',
    'biceps',
    'triceps',
    'quadriceps',
    'posterior_coxa',
    'gluteos',
    'panturrilhas',
    'abdomen',
    'pescoco',
    'antebraco',
  ]

  assert.deepEqual(Object.keys(REGION_REGISTRY), expectedRegions)
  for (const region of Object.values(REGION_REGISTRY)) {
    assert.equal(typeof region.builder, 'function')
  }
})

test('builds centered regional cutaways with separated muscle layers for every group', () => {
  const wholeBody = REGION_REGISTRY.whole.builder()
  const wholeBodyIds = [...new Set(wholeBody.muscleMeshes.map((mesh) => mesh.userData.muscleId))]
  assert.deepEqual(wholeBodyIds.sort(), MUSCLE_DATA.map((muscle) => muscle.id).sort())
  assert.deepEqual(wholeBody.root.position.toArray(), [0, 0, 0])
  assert.deepEqual(wholeBody.initialTarget.toArray(), [0, 0.95, 0])
  assert.deepEqual(wholeBody.initialCameraPosition.toArray(), [0, 0.95, 9.2])
  disposeSceneObject(wholeBody.root)

  for (const region of REGION_OPTIONS.filter(({ key }) => key !== 'whole')) {
    const scene = region.builder()
    const expectedIds = MUSCLE_DATA
      .filter((muscle) => muscle.regionKey === region.key)
      .map((muscle) => muscle.id)
    const actualIds = [...new Set(scene.muscleMeshes.map((mesh) => mesh.userData.muscleId))]

    assert.deepEqual(actualIds.sort(), expectedIds.sort(), region.label)
    assert.deepEqual(scene.root.position.toArray(), [0, 0, 0], region.label)
    assert.deepEqual(scene.initialTarget.toArray(), [0, 0, 0], region.label)
    assert.ok(scene.bones.children.length > 0, region.label)
    assert.ok(scene.layers.superficial.children.length > 0, region.label)
    assert.ok(scene.layers.superficial.children.every((mesh) => mesh.userData.layer === 'superficial'), region.label)
    assert.ok(scene.layers.profunda.children.every((mesh) => mesh.userData.layer === 'profunda'), region.label)
    disposeSceneObject(scene.root)
  }
})
