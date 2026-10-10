import { Icon } from '../kit'

export function FoldArrow({ open }: { open: boolean }) {
  return (
    <span className={`flex text-white/40 transition-transform ${open ? 'rotate-90' : ''}`}>
      <Icon size={12}>
        <path d="M9 6l6 6-6 6" />
      </Icon>
    </span>
  )
}
