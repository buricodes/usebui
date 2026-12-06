type HandoffTargets = {
  drawing: { forFast: (request: string) => void }
  panel: { open: (goal: string) => unknown }
}

export function routeHandoff(request: string, kind: string | undefined, targets: HandoffTargets) {
  if (kind === 'annotate') return targets.drawing.forFast(request)
  void targets.panel.open(request)
}
