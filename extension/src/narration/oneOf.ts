export function oneOf(first: string, ...others: string[]): string {
  const lines = [first, ...others]
  return lines[Math.floor(Math.random() * lines.length)] ?? first
}
