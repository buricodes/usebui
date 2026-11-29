const MAX_TERMS = 50
const MAX_TERM_CHARS = 20
const MIN_TERM_CHARS = 3
const MAX_ELEMENT_CHARS = 60
const MAX_ELEMENTS = 200
const ALWAYS = ['Bui']
const TERM_SOURCES = 'h1, h2, h3, h4, strong, b, code, th'
const WORD = /[A-Za-z][A-Za-z0-9+#]*(?:[.'][A-Za-z0-9+#]+)*/g
const COMMON = new Set([
  'about',
  'and',
  'are',
  'for',
  'from',
  'how',
  'into',
  'introduction',
  'notes',
  'overview',
  'part',
  'section',
  'that',
  'the',
  'this',
  'what',
  'when',
  'where',
  'which',
  'why',
  'with',
  'you',
  'your',
])

function isTerm(word: string): boolean {
  if (word.length < MIN_TERM_CHARS || word.length > MAX_TERM_CHARS) return false
  if (COMMON.has(word.toLowerCase())) return false
  return /[A-Z0-9]/.test(word)
}

export function keytermsFrom(texts: string[]): string[] {
  const seen = new Set<string>()
  const terms: string[] = []
  for (const word of [...ALWAYS, ...texts.flatMap((text) => text.match(WORD) ?? [])]) {
    const key = word.toLowerCase()
    if (seen.has(key) || !(ALWAYS.includes(word) || isTerm(word))) continue
    seen.add(key)
    terms.push(word)
    if (terms.length === MAX_TERMS) break
  }
  return terms
}

function distanceFromView(element: Element): number {
  const rect = element.getBoundingClientRect()
  return Math.abs(rect.top + rect.height / 2 - window.innerHeight / 2)
}

export function pageKeyterms(doc: Document = document): string[] {
  const texts = [...doc.querySelectorAll(TERM_SOURCES)]
    .slice(0, MAX_ELEMENTS)
    .map((element) => ({ element, text: element.textContent?.trim() ?? '' }))
    .filter(({ text }) => text !== '' && text.length <= MAX_ELEMENT_CHARS)
    .sort((a, b) => distanceFromView(a.element) - distanceFromView(b.element))
    .map(({ text }) => text)
  return keytermsFrom([doc.title, ...texts])
}
