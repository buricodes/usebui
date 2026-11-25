import { Icon } from '../kit'

export function HomeIcon() {
  return (
    <Icon size={19}>
      <path d="M3 11.5 12 4l9 7.5" />
      <path d="M5.5 10v9.5h13V10" />
    </Icon>
  )
}

export function MadeIcon({ size = 19 }: { size?: number }) {
  return (
    <Icon size={size}>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M8 15v-3M12 15V9M16 15v-5" />
    </Icon>
  )
}

export function ErrandIcon({ size = 19 }: { size?: number }) {
  return (
    <Icon size={size}>
      <path d="M5.5 8h13l-1 12h-11z" />
      <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
    </Icon>
  )
}

export function ChatIcon() {
  return (
    <Icon size={19}>
      <path d="M4 5.5h16v10H9l-5 4z" />
    </Icon>
  )
}

export function SettingsIcon() {
  return (
    <Icon size={19}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
    </Icon>
  )
}

export function MicIcon({ size = 13 }: { size?: number }) {
  return (
    <Icon size={size}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </Icon>
  )
}

export function BackIcon() {
  return (
    <Icon size={14}>
      <path d="M15 6l-6 6 6 6" />
    </Icon>
  )
}

export function CloseIcon() {
  return (
    <Icon size={19}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Icon>
  )
}
