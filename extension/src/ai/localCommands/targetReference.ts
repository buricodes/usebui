const PRONOUN_TARGETS = ['it', 'that', 'this']

export function isPronounTarget(target: string): boolean {
  return PRONOUN_TARGETS.includes(target.trim().toLowerCase())
}
