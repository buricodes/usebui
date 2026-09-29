export const CURSOR_GLIDE_DURATION_MS = 600
export const CURSOR_ANTICIPATE_DURATION_MS = 220

export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
