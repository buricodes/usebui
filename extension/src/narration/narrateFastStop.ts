import { oneOf } from './oneOf'

export function narrateTakeover(): string {
  return oneOf('Okay, all yours.', 'Sure, over to you.', "Got it, I'll hang back.")
}

export function narrateStopped(): string {
  return oneOf('Okay, stopping.', 'Righto, stopped.', 'Stopping there.')
}
