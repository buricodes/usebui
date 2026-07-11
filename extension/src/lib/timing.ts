export const CURSOR_GLIDE_DURATION_MS = 600

export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
