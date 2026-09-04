type TipCalloutProps = {
  text: string
}

export function TipCallout({ text }: TipCalloutProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[5px] rounded-[14px] border border-[#F5D33F]/32 bg-[#F5D33F]/14 px-3 py-[11px]">
      <span className="text-[12px] leading-none font-medium text-[#F5D33F]">Tip</span>
      <span className="text-[11.5px] leading-[1.45] font-normal text-white/72">{text}</span>
    </div>
  )
}
