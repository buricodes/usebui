const DOMAIN_PATTERN = /^([\w-]+\.)+[a-z]{2,}(:\d+)?(\/\S*)?$/i

export function normalizeSearchInput(input: string): string {
  const trimmed = input.trim()

  if (/^https?:\/\//i.test(trimmed)) return trimmed
  if (DOMAIN_PATTERN.test(trimmed)) return `https://${trimmed}`

  return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`
}
