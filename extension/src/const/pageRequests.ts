export const PAGE_REQUEST_EVENT = 'bui:page-request'

export type PageRequestPhase = 'start' | 'end'

export function requestSignal(phase: PageRequestPhase, id: number): string {
  return `${phase}:${id}`
}

export function readRequestSignal(detail: unknown): { phase: PageRequestPhase; id: number } | null {
  if (typeof detail !== 'string') return null
  const [phase, id] = detail.split(':')
  if ((phase !== 'start' && phase !== 'end') || !id) return null
  return { phase, id: Number(id) }
}
