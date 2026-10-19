let owner: object | null = null

export function beginPace(quick: boolean): () => void {
  const token = {}
  owner = quick ? token : null
  return () => {
    if (owner === token) owner = null
  }
}

export function isQuickPace(): boolean {
  return owner !== null
}
