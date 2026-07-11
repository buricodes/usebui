import type { BuiAction } from '../buiAi'

const GEMINI_MODEL = 'gemini-2.5-flash'
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`

const SYSTEM_INSTRUCTION = `You are Bui, an AI assistant embedded directly on a web page.
The user's message is either a command about the page, or ordinary conversation.
Classify it into exactly one of:
- "point": the user wants to be shown where something is on the page
- "scroll": the user wants the page scrolled to something
- "click": the user wants something clicked or activated
- "reply": anything else — greetings, questions, general chat

For "point"/"scroll"/"click", set "target" to a short phrase matching the visible
text of the element (e.g. "Sign Out", "pricing"), never a CSS selector or guess
at markup. For "reply", set "text" to your actual conversational answer.`

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    type: { type: 'string', enum: ['point', 'scroll', 'click', 'reply'] },
    target: { type: 'string' },
    text: { type: 'string' },
  },
  required: ['type'],
}

function parseAction(parsed: unknown): BuiAction | null {
  if (typeof parsed !== 'object' || parsed === null) return null
  const { type, target, text } = parsed as Record<string, unknown>

  if ((type === 'point' || type === 'scroll' || type === 'click') && typeof target === 'string') {
    return { type, target }
  }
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
