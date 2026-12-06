import { AnimatePresence, motion, useReducedMotion } from 'motion/react'

import { BUI_SANS_FONT } from '@/lib/buiFonts'
import type { Point } from '@/lib/geometry'
import type { ChatLine } from '@/session/chatLines'

import { BottomNav } from './BottomNav'
import { LAVA_CONTENT, PLAIN_CONTENT } from './boxLava'
import type { BoxTab } from './boxText'
import { ChatView } from './ChatView'
import { ErrandsView } from './ErrandsView'
import type { ErrandsProps } from './ErrandsView'
import { HomeView } from './HomeView'
import { LavaLayer } from './LavaLayer'
import { MadeView } from './MadeView'
import type { MadeProps } from './MadeView'
import { SettingsView } from './SettingsView'
import type { SettingsProps } from './SettingsView'

export type BuiBoxProps = {
  open: boolean
  tab: BoxTab
  onTab: (tab: BoxTab) => void
  onClose: () => void
  made: MadeProps | null
  errands: ErrandsProps
  chat: ChatLine[]
  settings: SettingsProps
  cursor: () => Point
}

function TabBody(props: BuiBoxProps) {
  const talk = props.settings.talkKeys.join(' ')
  switch (props.tab) {
    case 'made':
      return props.made ? <MadeView {...props.made} /> : <HomeOrEmpty {...props} />
    case 'errands':
      return <ErrandsView {...props.errands} />
    case 'chat':
      return <ChatView lines={props.chat} talkKeys={talk} />
    case 'settings':
      return <SettingsView {...props.settings} />
    default:
      return <HomeOrEmpty {...props} />
  }
}

function HomeOrEmpty(props: BuiBoxProps) {
  return (
    <HomeView
      cards={props.errands.cards}
      made={props.made?.kept ?? []}
      chat={props.chat}
      onTab={props.onTab}
      onOpenMade={(id) => {
        props.made?.onPick(id)
        props.onTab('made')
      }}
    />
  )
}

export function BuiBox(props: BuiBoxProps) {
  const reduceMotion = useReducedMotion()
  return (
    <AnimatePresence>
      {props.open ? (
        <motion.div
          key="bui-box"
          className="pointer-events-none fixed inset-0 z-[2147483000]"
          initial="hidden"
          animate="open"
          exit="gone"
        >
          {reduceMotion ? null : <LavaLayer cursor={props.cursor} />}
          <motion.div
            role="dialog"
            aria-label="Bui"
            tabIndex={-1}
            data-bui-box
            data-lenis-prevent
            onKeyDown={(event) => event.key === 'Escape' && props.onClose()}
            onWheel={(event) => event.stopPropagation()}
            onTouchMove={(event) => event.stopPropagation()}
            className="pointer-events-auto fixed right-4 bottom-4 flex h-[min(680px,calc(100vh-32px))] w-[min(900px,calc(100vw-32px))] origin-bottom-right [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.16)_transparent] flex-col overflow-hidden rounded-[28px] border border-solid border-white/12 bg-black text-white shadow-[0_30px_80px_rgba(0,0,0,0.45)] outline-none [&_*]:[scrollbar-width:thin] [&_*]:[scrollbar-color:rgba(255,255,255,0.16)_transparent]"
            style={{ fontFamily: BUI_SANS_FONT }}
            variants={reduceMotion ? PLAIN_CONTENT : LAVA_CONTENT}
          >
            <TabBody {...props} />
            <BottomNav tab={props.tab} onTab={props.onTab} onClose={props.onClose} />
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
