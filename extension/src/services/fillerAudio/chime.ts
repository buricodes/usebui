import { playChime } from '@/services/tts'

export function playWakeChime(): Promise<void> {
  return playChime('wake')
}

export function playGestureChime(): Promise<void> {
  return playChime('gesture')
}
