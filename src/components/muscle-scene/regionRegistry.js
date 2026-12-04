import { buildRegionalScene, buildWholeBodyScene } from './sceneBuilders.js'

function buildChestScene() {
  return buildRegionalScene('peito')
}

function buildBackScene() {
  return buildRegionalScene('costas')
}

function buildShoulderScene() {
  return buildRegionalScene('ombros')
}

function buildBicepsScene() {
  return buildRegionalScene('biceps')
}

function buildTricepsScene() {
  return buildRegionalScene('triceps')
}

function buildQuadricepsScene() {
  return buildRegionalScene('quadriceps')
}

function buildHamstringsScene() {
  return buildRegionalScene('posterior_coxa')
}

function buildGlutesScene() {
  return buildRegionalScene('gluteos')
}

function buildCalvesScene() {
  return buildRegionalScene('panturrilhas')
}

function buildAbdomenScene() {
  return buildRegionalScene('abdomen')
}

function buildNeckScene() {
  return buildRegionalScene('pescoco')
}

function buildForearmScene() {
  return buildRegionalScene('antebraco')
}

export const REGION_REGISTRY = {
  whole: {
    key: 'whole',
    label: 'Corpo Inteiro',
    builder: buildWholeBodyScene,
  },
  peito: {
    key: 'peito',
    label: 'Peito',
    builder: buildChestScene,
  },
  costas: {
    key: 'costas',
    label: 'Costas',
    builder: buildBackScene,
  },
  ombros: {
    key: 'ombros',
    label: 'Ombros',
    builder: buildShoulderScene,
  },
  biceps: {
    key: 'biceps',
    label: 'Bíceps',
    builder: buildBicepsScene,
  },
  triceps: {
    key: 'triceps',
    label: 'Tríceps',
    builder: buildTricepsScene,
  },
  quadriceps: {
    key: 'quadriceps',
    label: 'Quadríceps',
    builder: buildQuadricepsScene,
  },
  posterior_coxa: {
    key: 'posterior_coxa',
    label: 'Posterior de coxa',
    builder: buildHamstringsScene,
  },
  gluteos: {
    key: 'gluteos',
    label: 'Glúteos',
    builder: buildGlutesScene,
  },
  panturrilhas: {
    key: 'panturrilhas',
    label: 'Panturrilhas',
    builder: buildCalvesScene,
  },
  abdomen: {
    key: 'abdomen',
    label: 'Abdômen',
    builder: buildAbdomenScene,
  },
  pescoco: {
    key: 'pescoco',
    label: 'Pescoço',
    builder: buildNeckScene,
  },
  antebraco: {
    key: 'antebraco',
    label: 'Antebraço',
    builder: buildForearmScene,
  },
}

export const REGION_OPTIONS = Object.values(REGION_REGISTRY)

export function getRegionForMuscle(muscle) {
  return muscle?.regionKey ? REGION_REGISTRY[muscle.regionKey] : REGION_REGISTRY.whole
}
