import type { PageTarget } from '@/types/workspace'

type PageLocationRowProps = {
  target: PageTarget
  onPoint?: (target: PageTarget) => void
}

export function PageLocationRow({ target, onPoint }: PageLocationRowProps) {
  return (
    <div className="flex items-center gap-[11px] rounded-xl border border-white/9 bg-white/5 px-[11px] py-2.5">
      <span
        className="grid h-[22px] w-[22px] flex-none place-items-center rounded-[6px] text-[11px] leading-none font-medium text-[#1a1a1a]"
        style={{ background: target.tint }}
      >
        {target.step}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <span className="overflow-hidden text-[12.5px] leading-[1.2] font-normal text-ellipsis whitespace-nowrap text-white/86">
          {target.name}
        </span>
        <span className="text-[11px] leading-none font-normal text-white/42">{target.where}</span>
      </div>
      <button
        type="button"
        onClick={() => onPoint?.(target)}
        className="flex-none cursor-pointer rounded-full border border-white/20 bg-white/10 px-[11px] py-[7px] text-[11.5px] leading-none font-medium text-white"
      >
        Point
      </button>
    </div>
  )
}
