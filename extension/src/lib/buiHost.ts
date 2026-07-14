import { DOCK_HOST_ID } from '@/const/dom'

export function isInsideBuiUI(target: EventTarget | null): boolean {
  return target instanceof Element && target.id === DOCK_HOST_ID
}
