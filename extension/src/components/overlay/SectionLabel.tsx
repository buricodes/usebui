type SectionLabelProps = {
  label: string
  count?: string
}

export function SectionLabel({ label, count }: SectionLabelProps) {
  return (
    <div className="flex items-center gap-2 px-2 pb-1.5">
      <span className="flex-1 text-[11px] font-medium tracking-[.08em] text-white/42 uppercase">
        {label}
      </span>
      {count !== undefined && (
        <span className="text-[11px] font-normal text-white/35">{count}</span>
      )}
    </div>
  )
}
