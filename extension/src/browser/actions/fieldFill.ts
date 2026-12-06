import { fillElementValue, holdsValue } from '@/browser/actions/elementFiller'
import { editorShows, isRichEditor, replaceEditorText } from '@/browser/actions/richEditor'
import { isQuickPace } from '@/lib/pace'
import { wait } from '@/lib/timing'
import type { TrustedInputResult } from '@/services/trustedInput/protocol'

const FILL_CONFIRM_DELAY_MS = 100
const EDITOR_CONFIRM_DELAY_MS = 400

export type FillResult = {
  found: boolean
  valueConfirmed: boolean
  trustedInput?: TrustedInputResult
}

function fillConfirmDelay(replacedEditor: boolean): number {
  if (replacedEditor) return EDITOR_CONFIRM_DELAY_MS
  return isQuickPace() ? 0 : FILL_CONFIRM_DELAY_MS
}

export async function fillInto(element: HTMLElement, value: string): Promise<FillResult> {
  element.focus()
  const trustedInput = isRichEditor(element) ? await replaceEditorText(element, value) : undefined
  const replaced = trustedInput === 'done'
  if (!replaced) fillElementValue(element, value)
  await wait(fillConfirmDelay(replaced))
  const valueConfirmed = replaced ? editorShows(element, value) : holdsValue(element, value)
  return { found: true, valueConfirmed, trustedInput }
}
