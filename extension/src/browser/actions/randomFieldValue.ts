import { getFieldLabel } from './elementFinder'

const RANDOM_FIRST_NAMES = ['Alex', 'Sam', 'Jordan', 'Taylor', 'Morgan', 'Casey', 'Riley', 'Jamie']
const RANDOM_LAST_NAMES = ['Smith', 'Johnson', 'Lee', 'Brown', 'Garcia', 'Patel', 'Kim', 'Nguyen']
const RANDOM_WORDS = ['sample', 'demo', 'preview', 'quick', 'note', 'draft', 'example', 'test']
const RANDOM_DOMAINS = ['example.com', 'test.dev', 'mail.com']

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)] as T
}

function randomDigits(length: number): string {
  return Array.from({ length }, () => Math.floor(Math.random() * 10)).join('')
}

function randomEmail(): string {
  return `${pick(RANDOM_WORDS)}${randomDigits(3)}@${pick(RANDOM_DOMAINS)}`
}

function randomName(): string {
  return `${pick(RANDOM_FIRST_NAMES)} ${pick(RANDOM_LAST_NAMES)}`
}

function randomPhone(): string {
  return `555-${randomDigits(3)}-${randomDigits(4)}`
}

function randomSentence(): string {
  return `This is a ${pick(RANDOM_WORDS)} message.`
}

function randomWord(): string {
  return pick(RANDOM_WORDS)
}

function randomNumber(): string {
  return String(Math.floor(Math.random() * 100) + 1)
}

function randomUrl(): string {
  return `https://${pick(RANDOM_WORDS)}.com`
}

function randomDate(): string {
  const year = 2024 + Math.floor(Math.random() * 2)
  const month = String(Math.floor(Math.random() * 12) + 1).padStart(2, '0')
  const day = String(Math.floor(Math.random() * 28) + 1).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const LABEL_KEYWORD_GENERATORS: { keywords: string[]; generate: () => string }[] = [
  { keywords: ['email'], generate: randomEmail },
  { keywords: ['phone', 'tel', 'mobile'], generate: randomPhone },
  { keywords: ['name'], generate: randomName },
  { keywords: ['url', 'website', 'link'], generate: randomUrl },
  { keywords: ['message', 'comment', 'bio', 'description', 'about'], generate: randomSentence },
  { keywords: ['date', 'birthday', 'dob'], generate: randomDate },
  { keywords: ['age', 'number', 'quantity', 'amount'], generate: randomNumber },
]

export function generateRandomFieldValue(element: HTMLElement): string {
  const type = element instanceof HTMLInputElement ? element.type : ''

  if (type === 'email') return randomEmail()
  if (type === 'tel') return randomPhone()
  if (type === 'url') return randomUrl()
  if (type === 'number' || type === 'range') return randomNumber()
  if (type === 'date') return randomDate()

  const label = getFieldLabel(element).toLowerCase()
  const match = LABEL_KEYWORD_GENERATORS.find((entry) =>
    entry.keywords.some((keyword) => label.includes(keyword)),
  )
  if (match) return match.generate()

  if (element instanceof HTMLTextAreaElement) return randomSentence()
  return randomWord()
}
