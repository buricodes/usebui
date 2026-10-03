import type { OverlayFooterInfo } from '@/types/workspace'

type OverlayFooterBarProps = {
  footer: OverlayFooterInfo
}

export function OverlayFooterBar({ footer }: OverlayFooterBarProps) {
  return (
    <div className="flex flex-none items-center gap-2.5 border-t border-white/10 bg-white/5 px-4 py-2.5">
      <span className="bui-blink h-1.5 w-1.5 rounded-full bg-[#28C840]" />
      <span className="text-[12.5px] leading-none font-medium">{footer.fileName}</span>
      <span className="text-[12px] leading-none font-normal text-white/50">{footer.meta}</span>
      <div className="flex-1" />
      <span className="text-[12px] leading-none font-normal whitespace-nowrap text-white/45">
        {footer.hint}
      </span>
    </div>
  )
}
