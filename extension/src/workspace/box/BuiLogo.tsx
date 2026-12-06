import { BuiMark } from '../shell/BuiMark'

const LOGO_PATH = 'icons/icon-128.png'

function logoUrl(): string | undefined {
  return typeof chrome !== 'undefined' ? chrome.runtime?.getURL?.(LOGO_PATH) : undefined
}

export function BuiLogo({ size }: { size: number }) {
  const src = logoUrl()
  if (!src) return <BuiMark size={size} />
  return <img src={src} alt="" width={size} height={size} className="flex-none" />
}
