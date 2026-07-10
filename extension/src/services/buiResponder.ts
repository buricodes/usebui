type CannedResponse = {
  keywords: string[]
  answer: string
}

const CANNED_RESPONSES: CannedResponse[] = [
  {
    keywords: ['whats up', "what's up", 'hey', 'hello', 'hi'],
    answer:
      "Hey! I'm Bui — I read the page with you and can point things out, fill in forms, or explain what's on screen. What do you need?",
  },
  {
    keywords: ['find', 'where'],
    answer:
      "Point me at what you're looking for and I'll scan the page and highlight exactly where it is.",
  },
  {
    keywords: ['explain', 'what is', 'what does'],
    answer:
      "Highlight or describe the part you're stuck on and I'll break it down in plain language.",
  },
]

const DEFAULT_RESPONSE =
  "Got it — thanks for trying Bui! Real AI answers aren't wired up yet, so this is just a canned reply for now."

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function matchesKeyword(question: string, keyword: string): boolean {
  return new RegExp(`\\b${escapeRegExp(keyword)}\\b`, 'i').test(question)
}

export function getBuiResponse(question: string): string {
  const match = CANNED_RESPONSES.find((entry) =>
    entry.keywords.some((keyword) => matchesKeyword(question, keyword)),
  )
  return match?.answer ?? DEFAULT_RESPONSE
}
