import { Button, Text } from '../kit'
import { ChatIcon, CloseIcon, ErrandIcon, HomeIcon, MadeIcon, SettingsIcon } from './boxIcons'
import { BOX_TABS } from './boxText'
import type { BoxTab } from './boxText'

const TAB_ICONS: Record<BoxTab, () => React.JSX.Element> = {
  home: HomeIcon,
  made: () => <MadeIcon />,
  errands: () => <ErrandIcon />,
  chat: ChatIcon,
  settings: SettingsIcon,
}

type BottomNavProps = { tab: BoxTab; onTab: (tab: BoxTab) => void; onClose: () => void }

export function BottomNav({ tab, onTab, onClose }: BottomNavProps) {
  return (
    <nav className="flex flex-none items-center justify-center gap-1.5 border-t border-solid border-white/8 px-4 pt-2 pb-3">
      {BOX_TABS.map(({ id, label }) => {
        const TabIcon = TAB_ICONS[id]
        const chosen = tab === id
        return (
          <Button
            key={id}
            variant="bare"
            onClick={() => onTab(id)}
            aria-current={chosen ? 'page' : undefined}
            className={`flex cursor-pointer flex-col items-center gap-1 border-none bg-transparent px-[18px] py-1.5 ${chosen ? 'text-white' : 'text-white/50 hover:text-white/80'}`}
          >
            <span className={chosen ? 'text-[#ff9061]' : ''}>
              <TabIcon />
            </span>
            <Text variant="meta" className={chosen ? 'font-semibold' : ''}>
              {label}
            </Text>
          </Button>
        )
      })}
      <span className="mx-2 h-7 w-px bg-white/10" />
      <Button
        variant="bare"
        onClick={onClose}
        aria-label="Close"
        className="flex cursor-pointer flex-col items-center gap-1 border-none bg-transparent px-[18px] py-1.5 text-white/50 hover:text-white/80"
      >
        <CloseIcon />
        <Text variant="meta">Close</Text>
      </Button>
    </nav>
  )
}
