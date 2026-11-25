import { Icon } from '../kit'

export function OpenPageIcon() {
  return (
    <Icon size={14}>
      <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </Icon>
  )
}

export function ZoomIcon({ plus }: { plus: boolean }) {
  return (
    <Icon size={16}>
      <circle cx="11" cy="11" r="6.5" />
      <path d={plus ? 'M8.5 11h5M11 8.5v5M16 16l4 4' : 'M8.5 11h5M16 16l4 4'} />
    </Icon>
  )
}

export function StepIcon({ forward }: { forward: boolean }) {
  return (
    <Icon size={18}>
      <path d={forward ? 'M9 6l6 6-6 6' : 'M15 6l-6 6 6 6'} />
    </Icon>
  )
}

export function ShutIcon() {
  return (
    <Icon size={18}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Icon>
  )
}
