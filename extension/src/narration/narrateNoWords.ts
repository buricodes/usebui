import { oneOf } from './oneOf'

export function narrateNoWords(): string {
  return oneOf("Didn't quite catch that.", 'Sorry, that one slipped past me.', 'Come again?')
}
