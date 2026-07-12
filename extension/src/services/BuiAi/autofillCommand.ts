import { stripBuiPrefix } from './buiPrefix'

const AUTOFILL_PATTERNS = [
  /^autofill(?:\s+(?:this|the))?(?:\s+(?:form|page))?$/i,
  /^fill\s+(?:in\s+)?(?:all|everything)(?:\s+(?:the\s+)?(?:fields?|form))?(?:\s+(?:with\s+)?random(?:ly)?(?:\s+data)?)?$/i,
  /^fill\s+(?:in\s+)?(?:the\s+)?form(?:\s+with\s+random(?:\s+data)?)?$/i,
  /^randomly\s+fill(?:\s+(?:this|the))?(?:\s+(?:form|page))?$/i,
  /^fill\s+(?:in\s+)?random(?:\s+data)?$/i,
]

export function isAutofillCommand(message: string): boolean {
  const withoutPrefix = stripBuiPrefix(message).trim()
  return AUTOFILL_PATTERNS.some((pattern) => pattern.test(withoutPrefix))
}
