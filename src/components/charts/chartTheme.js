// Peças compartilhadas pelos gráficos: paleta, eixos, tooltip e painéis.
// Paleta categórica validada (modo escuro, superfície #18181b) para daltonismo
// e contraste. Atribua as cores sempre nesta ordem, nunca reciclando.
export const chartColors = {
  series: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
  primary: '#338ced',
  increase: '#338ced',
  decrease: '#eb6263',
  // Metas e referências usam tinta neutra, não uma cor de série.
  reference: '#9c9c9c',
  referenceBand: 'rgba(156, 156, 156, 0.12)',
  grid: '#27272a',
  axis: '#474747',
  tick: '#9c9c9c',
  surface: '#18181b',
}

export const chartMargin = { top: 8, right: 16, bottom: 4, left: 0 }

export const gridProps = { stroke: chartColors.grid, vertical: false }

export const axisProps = {
  stroke: chartColors.axis,
  tick: { fontSize: 11, fill: chartColors.tick },
  tickLine: false,
}

export const lineProps = {
  strokeWidth: 2,
  dot: { r: 3, strokeWidth: 0 },
  activeDot: { r: 5, stroke: chartColors.surface, strokeWidth: 2 },
  isAnimationActive: false,
}

export const barRadius = [4, 4, 0, 0]

export const cursorProps = { fill: 'rgba(255,255,255,0.04)' }

export function formatNumber(value, digits = 0) {
  if (value == null || Number.isNaN(Number(value))) return '—'
  return Number(value).toLocaleString('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export function formatSigned(value, digits = 1, unit = '') {
  if (value == null) return '—'
  const rounded = Number(Number(value).toFixed(digits))
  const prefix = rounded > 0 ? '+' : ''
  return `${prefix}${formatNumber(rounded, digits)}${unit ? ` ${unit}` : ''}`
}

// Arredonda para cima até um valor "redondo" (1, 2, 2,5, 5 × 10^n), para que
// os eixos tenham marcações legíveis.
export function niceCeil(value) {
  if (!(value > 0)) return 1
  const magnitude = 10 ** Math.floor(Math.log10(value))
  const step = [1, 2, 2.5, 5, 10].find((factor) => factor * magnitude >= value)
  return step * magnitude
}

// Marcações igualmente espaçadas de 0 até um máximo redondo.
export function niceTicks(maxValue, count = 4) {
  const max = niceCeil(maxValue)
  const step = niceCeil(max / count)
  const ticks = []
  for (let tick = 0; tick <= max + step / 2; tick += step) ticks.push(Number(tick.toFixed(6)))
  return ticks
}
