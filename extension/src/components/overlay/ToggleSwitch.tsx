type ToggleSwitchProps = {
  enabled: boolean
}

export function ToggleSwitch({ enabled }: ToggleSwitchProps) {
  return (
    <span
      className="flex h-[18px] w-[30px] rounded-full p-[2px] transition-colors"
      style={{
        justifyContent: enabled ? 'flex-end' : 'flex-start',
        background: enabled ? '#F5D33F' : 'rgba(255,255,255,.18)',
      }}
    >
      <span
        className="h-[14px] w-[14px] rounded-full transition-colors"
        style={{ background: enabled ? '#1a1a1a' : 'rgba(255,255,255,.7)' }}
      />
    </span>
  )
}
