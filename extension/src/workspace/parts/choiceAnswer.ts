export function choiceAnswer(question: string, picked: string[]): string {
  return `${question} ${picked.join(', ')}`
}

export function togglePick(picked: string[], option: string, multiple: boolean): string[] {
  if (!multiple) return [option]
  return picked.includes(option) ? picked.filter((entry) => entry !== option) : [...picked, option]
}
