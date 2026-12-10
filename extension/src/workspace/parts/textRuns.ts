type TextRun = { text: string; strong: boolean }

type CitedRun = { text: string } | { cite: string[] }

const CITATION_MARKER = /\s?\[(s\d+(?:\s*,\s*s\d+)*)\]/g
const MARKDOWN_LINK = /\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g
const LINK_OR_URL =
  /\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)|(https?:\/\/[^\s<>()[\]]*[^\s<>()[\].,;:!?'"])/g

export type LinkedRun = { text: string } | { label: string; url: string }

export function splitStrong(text: string): TextRun[] {
  return text
    .split('**')
    .map((piece, index) => ({ text: piece, strong: index % 2 === 1 }))
    .filter((run) => run.text !== '')
}

function idsOf(marker: string): string[] {
  return marker.split(',').map((id) => id.trim())
}

export function splitCitations(text: string): CitedRun[] {
  const runs: CitedRun[] = []
  let from = 0
  for (const match of text.matchAll(CITATION_MARKER)) {
    if (match.index > from) runs.push({ text: text.slice(from, match.index) })
    runs.push({ cite: idsOf(match[1] ?? '') })
    from = match.index + match[0].length
  }
  if (from < text.length) runs.push({ text: text.slice(from) })
  return runs
}

export function splitLinks(text: string): LinkedRun[] {
  const runs: LinkedRun[] = []
  let from = 0
  for (const match of text.matchAll(LINK_OR_URL)) {
    if (match.index > from) runs.push({ text: text.slice(from, match.index) })
    const bare = match[3]
    runs.push(bare ? { label: bare, url: bare } : { label: match[1] ?? '', url: match[2] ?? '' })
    from = match.index + match[0].length
  }
  if (from < text.length) runs.push({ text: text.slice(from) })
  return runs
}

export function withoutLinks(text: string): string {
  return text.replace(MARKDOWN_LINK, '$1')
}

export function replaceCitations(text: string, write: (ids: string[]) => string): string {
  return text.replace(CITATION_MARKER, (_marker, ids: string) => write(idsOf(ids)))
}

export function onlyCitations(text: string): boolean {
  const runs = splitCitations(text)
  return (
    runs.some((run) => 'cite' in run) &&
    runs.every((run) => 'cite' in run || run.text.replace(/[\s.,;:]/g, '') === '')
  )
}
