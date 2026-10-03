type SegmentedToggleProps<T extends string> = {
  options: T[]
  value: T
  onChange: (value: T) => void
}

export function SegmentedToggle<T extends string>({
  options,
  value,
  onChange,
}: SegmentedToggleProps<T>) {
  return (
    <div className="flex gap-0.5 rounded-full bg-white/8 p-0.5">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          className="cursor-pointer rounded-full px-[11px] py-1.5 text-[11.5px] leading-none font-medium"
          style={{
            background: value === option ? '#fff' : 'transparent',
            color: value === option ? '#1a1a1a' : 'rgba(255,255,255,.6)',
          }}
        >
          {option}
        </button>
      ))}
    </div>
  )
}
