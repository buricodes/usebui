type PanelStatusLineProps = {
  headline: string
}

export function PanelStatusLine({ headline }: PanelStatusLineProps) {
  return (
    <div className="flex flex-none flex-col gap-2">
      <span className="text-[11px] font-medium tracking-[.09em] text-[#F5D33F] uppercase">
        Saying right now
      </span>
      <p className="m-0 text-[21px] leading-[1.3] font-normal text-pretty text-white">{headline}</p>
    </div>
  )
}
