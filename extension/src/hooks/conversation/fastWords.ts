type WordsSource =
  { kind: 'typed'; text: string } | { kind: 'voice'; recording: { transcript?: string } }

export function fastWordsOf(origin: WordsSource): string | undefined {
  if (origin.kind === 'typed') return origin.text.trim() || undefined
  return origin.recording.transcript?.trim() || undefined
}
