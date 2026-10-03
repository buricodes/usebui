import type { SourcePanelItem } from '@/types/workspace'

type PageSectionRowProps = {
  item: SourcePanelItem
}

export function PageSectionRow({ item }: PageSectionRowProps) {
  return (
    <div
      className="flex items-center gap-[9px] rounded-[9px] px-2 py-[7px] text-[12.5px] leading-none font-normal"
      style={{
        background: item.active ? 'rgba(255,255,255,.12)' : undefined,
        color: item.active ? '#fff' : 'rgba(255,255,255,.6)',
      }}
    >
      <span className="h-[5px] w-[5px] rounded-full" style={{ background: item.dotColor }} />
      <span className="flex-1 overflow-hidden text-ellipsis whitespace-nowrap">{item.name}</span>
      <span className="text-[11px] leading-none font-normal opacity-50">{item.count}</span>
    </div>
  )
}
