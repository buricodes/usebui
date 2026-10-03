import type { SavedDocItem } from '@/types/workspace'

type SavedDocRowProps = {
  item: SavedDocItem
}

export function SavedDocRow({ item }: SavedDocRowProps) {
  return (
    <div className="flex items-center gap-[9px] rounded-[9px] px-2 py-[7px]">
      <span className="h-6 w-5 flex-none rounded-[4px]" style={{ background: item.tint }} />
      <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <span className="overflow-hidden text-[12.5px] leading-[1.2] font-normal text-ellipsis whitespace-nowrap text-white/78">
          {item.name}
        </span>
        <span className="text-[11px] leading-none font-normal text-white/40">{item.meta}</span>
      </div>
    </div>
  )
}
