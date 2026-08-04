export const FILLER_CLIPS = {
  thereItIs: 'there-it-is.mp3',
  almostDone: 'almost-done.mp3',
  checking: 'checking.mp3',
  done: 'done.mp3',
  gotIt: 'got-it.mp3',
  hmm: 'hmm.mp3',
  interesting: 'interesting.mp3',
  lemmeCheck: 'lemme-check.mp3',
  letsSee: 'lets-see.mp3',
  okay: 'okay.mp3',
  oneMoment: 'one-moment.mp3',
} as const

export type FillerClip = keyof typeof FILLER_CLIPS

// INFO: provisional grouping by where each clip reads in a wait — not mutually exclusive, just how these sort today.
export type FillerCategory = 'beginning' | 'middle' | 'end'

export const FILLER_CATEGORIES: Record<FillerCategory, FillerClip[]> = {
  beginning: ['checking', 'lemmeCheck', 'letsSee', 'okay'],
  middle: ['hmm', 'interesting'],
  end: ['almostDone', 'done', 'gotIt', 'thereItIs'],
}

export function pickFillerClip(category: FillerCategory): FillerClip {
  const clips = FILLER_CATEGORIES[category]
  return clips[Math.floor(Math.random() * clips.length)] ?? clips[0] ?? 'okay'
}
