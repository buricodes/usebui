import { describe, expect, it } from 'vitest'

import { createSpeechLevel } from './speechLevel'

const MIN = 0.02

function run(levels: number[]): boolean[] {
  const isSpeech = createSpeechLevel(MIN)
  return levels.map(isSpeech)
}

describe('createSpeechLevel', () => {
  it('hears speech in a quiet room and silence after it', () => {
    const heard = run([0.005, 0.15, 0.2, 0.12, 0.004, 0.003])
    expect(heard).toEqual([false, true, true, true, false, false])
  })

  it('counts a steady fan as silence once it has settled', () => {
    const fan = Array.from({ length: 80 }, () => 0.035)
    const heard = run([...fan, 0.2, 0.18, ...fan.slice(0, 5)])
    expect(heard.slice(70, 80).every((speech) => !speech)).toBe(true)
    expect(heard.slice(80, 82)).toEqual([true, true])
    expect(heard.slice(82).every((speech) => !speech)).toBe(true)
  })

  it('keeps hearing a long stretch of talking with small gaps', () => {
    const talking = Array.from({ length: 50 }, (_, i) => (i % 8 === 7 ? 0.01 : 0.18))
    const heard = run(talking)
    expect(heard.filter((speech, i) => talking[i] === 0.18 && !speech)).toHaveLength(0)
  })
})
