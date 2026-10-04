type PanelWindowControlsProps = {
  onClose: () => void
  onMinimize: () => void
}

export function PanelWindowControls({ onClose, onMinimize }: PanelWindowControlsProps) {
  return (
    <div className="flex flex-none items-center gap-2 border-b border-white/10 bg-white/6 px-4 py-[11px]">
      <button
        type="button"
        onClick={onClose}
        title="Close"
        className="h-3 w-3 cursor-pointer rounded-full border-none bg-[#FF5F57] p-0"
      />
      <button
        type="button"
        onClick={onMinimize}
        title="Minimize"
        className="h-3 w-3 cursor-pointer rounded-full border-none bg-[#FEBC2E] p-0"
      />
      <span className="h-3 w-3 rounded-full bg-[#28C840]" />
    </div>
  )
}
