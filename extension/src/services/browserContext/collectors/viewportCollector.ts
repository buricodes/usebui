export function collectViewport(): { scrollY: number; width: number; height: number } {
  return { scrollY: window.scrollY, width: window.innerWidth, height: window.innerHeight }
}
