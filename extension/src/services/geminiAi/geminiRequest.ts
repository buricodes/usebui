import type { BuiAction } from '../buiAi'

const GEMINI_MODEL = 'gemini-2.5-flash'
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`

const SYSTEM_INSTRUCTION = `You are Bui, an AI assistant embedded directly on a web page.
The user's message is either a command about the page, or ordinary conversation.
Classify it into exactly one of:
- "point": the user wants to be shown where something is on the page
- "scroll": the user wants the page scrolled to something
- "click": the user wants something clicked or activated
- "fill": the user wants a specific form field filled in with a specific value
- "autofill": the user wants every empty field on the page filled with
  placeholder/random data, with no specific field or value named (e.g. "fill
  all fields with random data", "autofill this form")
- "search": the user wants to search the web or go to a website that isn't
  this one (e.g. "search for cat pictures", "google the weather", "look up
  react hooks") — this opens a new tab, it never touches the current page
- "reply": anything else — greetings, questions, general chat

For "point"/"scroll"/"click", set "target" to a short phrase matching the visible
text of the element (e.g. "Sign Out", "pricing"), never a CSS selector or guess
at markup. For "fill", set "target" to a short phrase describing the field (its
label or placeholder, e.g. "email", "search box") and "value" to the exact text
to type into it. "autofill" takes no target or value. For "search", set "query"
to what to search for or the URL to go to. For "reply", set "text" to your
actual conversational answer.`

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    type: {
      type: 'string',
      enum: ['point', 'scroll', 'click', 'fill', 'autofill', 'search', 'reply'],
    },
    target: { type: 'string' },
    value: { type: 'string' },
    query: { type: 'string' },
    text: { type: 'string' },
  },
  required: ['type'],
}

function parseAction(parsed: unknown): BuiAction | null {
  if (typeof parsed !== 'object' || parsed === null) return null
  const { type, target, value, query, text } = parsed as Record<string, unknown>

  if ((type === 'point' || type === 'scroll' || type === 'click') && typeof target === 'string') {
    return { type, target }
  }
  if (type === 'fill' && typeof target === 'string' && typeof value === 'string') {
    return { type: 'fill', target, value }
  }
  if (type === 'autofill') return { type: 'autofill' }
  if (type === 'search' && typeof query === 'string') return { type: 'search', query }
  if (type === 'reply' && typeof text === 'string') return { type: 'reply', text }
  return null
}

export async function requestGeminiAction(
  message: string,
  apiKey: string,
): Promise<BuiAction | null> {
  try {
    const response = await fetch(`${GEMINI_ENDPOINT}?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
        contents: [{ parts: [{ text: message }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
        },
      }),
    })
    if (!response.ok) return null

    const data = await response.json()
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text
    if (typeof raw !== 'string') return null

    return parseAction(JSON.parse(raw))
  } catch {
    return null
  }
}
