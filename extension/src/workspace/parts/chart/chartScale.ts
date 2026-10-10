const NICE_STEPS = [1, 2, 2.5, 5, 10]

const SERIES_COLOURS = [
  '#3987e5',
  '#d95926',
  '#199e70',
  '#c98500',
  '#d55181',
  '#008300',
  '#9085e9',
  '#e66767',
]

const SINGLE_SERIES_COLOUR = '#F5D33F'
const QUIET_BAR_COLOUR = 'rgba(255,255,255,.22)'
const QUIET_BELOW_SHARE = 0.4
const MAX_LABELLED_BARS = 8

export function seriesColour(index: number, count: number): string {
  if (count === 1) return SINGLE_SERIES_COLOUR
  return SERIES_COLOURS[index % SERIES_COLOURS.length] ?? SINGLE_SERIES_COLOUR
}

export function singleBarColour(value: number, max: number): string {
  return max > 0 && value / max > QUIET_BELOW_SHARE ? SINGLE_SERIES_COLOUR : QUIET_BAR_COLOUR
}

export function labelsEveryBar(seriesCount: number, barCount: number): boolean {
  return seriesCount === 1 && barCount <= MAX_LABELLED_BARS
}

export function changeSinceFirst(part: {
  series: { values: number[] }[]
  labels: string[]
}): string | undefined {
  if (part.series.length !== 1) return undefined
  const values = part.series[0]?.values ?? []
  const first = values[0]
  const last = values[values.length - 1]
  if (first === undefined || last === undefined || first === 0 || values.length < 2)
    return undefined
  const percent = ((last - first) / Math.abs(first)) * 100
  const rounded = Number.isInteger(percent) ? String(percent) : percent.toFixed(1)
  return `${percent >= 0 ? '+' : ''}${rounded}% since ${part.labels[0] ?? 'the start'}`
}

export type Scale = { min: number; max: number; ticks: number[] }

function niceStep(range: number, tickCount: number): number {
  const rough = range / tickCount
  const magnitude = 10 ** Math.floor(Math.log10(rough))
  const step = NICE_STEPS.find((candidate) => candidate * magnitude >= rough) ?? 10
  return step * magnitude
}

export function niceScale(values: number[], fromZero = true, tickCount = 4): Scale {
  const finite = values.filter(Number.isFinite)
  const floor = fromZero ? [0] : []
  const low = Math.min(...floor, ...finite)
  const high = Math.max(...floor, ...finite)
  if (high === low) return { min: low, max: low + 1, ticks: [low, low + 1] }

  const step = niceStep(high - low, tickCount)
  const min = Math.floor(low / step) * step
  const max = Math.ceil(high / step) * step
  const ticks: number[] = []
  for (let tick = min; tick <= max + step / 2; tick += step)
    ticks.push(Number(tick.toPrecision(12)))
  return { min, max, ticks }
}

export function project(value: number, scale: Scale, length: number): number {
  return ((value - scale.min) / (scale.max - scale.min)) * length
}

const CURRENCY_SYMBOLS = new Set(['£', '$', '€', '¥'])

const COMPACT = new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 })

export function formatTick(value: number, scale: Scale): string {
  const compact = Math.max(Math.abs(scale.min), Math.abs(scale.max)) >= 10000
  return compact ? COMPACT.format(value) : value.toLocaleString('en-GB')
}

export function formatValue(value: number, unit?: string): string {
  const text = Math.abs(value) >= 10000 ? COMPACT.format(value) : value.toLocaleString('en-GB')
  if (!unit) return text
  if (CURRENCY_SYMBOLS.has(unit)) return value < 0 ? `-${unit}${text.slice(1)}` : `${unit}${text}`
  return unit === '%' ? `${text}%` : `${text} ${unit}`
}
