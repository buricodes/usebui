export function collectSelectedText(): string | undefined {
  const text = window.getSelection()?.toString().trim()
  return text || undefined
}
