import type { ReactNode } from 'react'

import { isFinished } from '@/execution/fast/taskCards'
import type { TaskCard } from '@/execution/fast/taskCards'
import type { ChatLine } from '@/session/chatLines'

import { Button, Text } from '../kit'
import type { PanelView } from '../panelRun'
import { ErrandIcon, MicIcon } from './boxIcons'
import { greetingFor, homeLine } from './boxText'
import type { BoxTab } from './boxText'
import { figuresOf, snippetOf } from './homeData'
import { PanelKindIcon } from './PanelKindIcon'
import { panelTitle, shortGoal } from './panelTitle'

export type HomeProps = {
  cards: TaskCard[]
  made: PanelView[]
  chat: ChatLine[]
  onTab: (tab: BoxTab) => void
  onOpenMade: (id: string) => void
}

const TRY_SAYING = ['What is on this page?', 'Compare these for me', 'Show me how to…']

function Label({ children }: { children: ReactNode }) {
  return (
    <Text variant="label" tone="faint" className="pb-2">
      {children}
    </Text>
  )
}

function Latest({ view, onOpen }: { view: PanelView; onOpen: () => void }) {
  const snippet = snippetOf(view.parts)
  return (
    <div className="flex flex-col">
      <Label>Pick up where you left off</Label>
      <Button
        variant="bare"
        onClick={onOpen}
        className="flex w-full cursor-pointer items-start gap-3.5 border-x-0 border-t border-b border-solid border-white/10 bg-transparent py-4 text-left hover:bg-white/[0.02]"
      >
        <span className="pt-0.5 text-[#ff9061]">
          <PanelKindIcon parts={view.parts} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <Text variant="subtitle" tone="strong">
            {panelTitle(view.parts, view.goal)}
          </Text>
          <Text variant="meta" tone="faint">
            {view.source.host || view.source.title || 'Library'}
          </Text>
          {snippet && (
            <Text as="p" variant="body" tone="soft" className="line-clamp-3 pt-1">
              {snippet}
            </Text>
          )}
        </span>
        <Text variant="smallEmphasis" tone="strong" className="pt-0.5">
          Open
        </Text>
      </Button>
    </div>
  )
}

function Recent({ views, onOpen }: { views: PanelView[]; onOpen: (id: string) => void }) {
  if (views.length === 0) return null
  return (
    <div className="flex flex-col">
      <Label>Recent</Label>
      {views.map((view) => (
        <Button
          key={view.id}
          variant="bare"
          onClick={() => onOpen(view.id)}
          className="flex w-full cursor-pointer items-center gap-3 border-x-0 border-t-0 border-b border-solid border-white/7 bg-transparent py-2.5 text-left last:border-b-0"
        >
          <span className="text-white/45">
            <PanelKindIcon parts={view.parts} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <Text variant="emphasis" tone="body" className="truncate">
              {panelTitle(view.parts, view.goal)}
            </Text>
            <Text variant="meta" tone="faint" className="truncate">
              {view.source.host || view.source.title}
            </Text>
          </span>
        </Button>
      ))}
    </div>
  )
}

function TodayFigures({
  made,
  cards,
  chat,
}: {
  made: number
  cards: TaskCard[]
  chat: ChatLine[]
}) {
  const figures = figuresOf({
    made,
    errands: cards.filter((card) => card.activity === 'done').length,
    said: chat.length,
  })
  return (
    <div className="flex flex-col">
      <Label>Today</Label>
      <div className="flex border-y border-solid border-white/10 py-3.5">
        {figures.map((figure, index) => (
          <span
            key={figure.label}
            className={`flex flex-1 flex-col gap-1 ${index > 0 ? 'border-l border-solid border-white/10 pl-4' : ''}`}
          >
            <Text
              variant="heading"
              tone="strong"
              style={index === 0 ? { color: '#FF9061' } : undefined}
            >
              {figure.value}
            </Text>
            <Text variant="meta" tone="muted">
              {figure.label}
            </Text>
          </span>
        ))}
      </div>
    </div>
  )
}

function OnTheGo({ cards, onTab }: { cards: TaskCard[]; onTab: HomeProps['onTab'] }) {
  return (
    <div className="flex flex-col">
      <Label>On the go</Label>
      {cards.length === 0 ? (
        <Text variant="small" tone="faint">
          Nothing running. Ask for research and Bui runs off to dig.
        </Text>
      ) : (
        cards.map((card) => (
          <Button
            key={card.taskId}
            variant="row"
            onClick={() => onTab('errands')}
            className="gap-3 px-0"
          >
            <span className="h-2 w-2 flex-none rounded-full bg-[#ff9061] shadow-[0_0_0_4px_rgba(255,144,97,0.18)]" />
            <span className="flex min-w-0 flex-1 flex-col">
              <Text variant="emphasis" tone="strong" className="truncate">
                {shortGoal(card.goal)}
              </Text>
              <Text variant="meta" tone="muted" className="truncate">
                {card.step || 'Getting started'}
              </Text>
            </span>
            <ErrandIcon size={15} />
          </Button>
        ))
      )}
    </div>
  )
}

function LastSaid({ chat, onTab }: { chat: ChatLine[]; onTab: HomeProps['onTab'] }) {
  const last = chat.at(-1)
  if (!last) return null
  return (
    <div className="flex flex-col">
      <Label>Last said</Label>
      <Button
        variant="bare"
        onClick={() => onTab('chat')}
        className="cursor-pointer border-none bg-transparent p-0 text-left"
      >
        <Text as="p" variant="body" tone="soft" className="line-clamp-2">
          {last.role === 'bui' ? 'Bui: ' : 'You: '}
          {last.text}
        </Text>
      </Button>
    </div>
  )
}

function TrySaying() {
  return (
    <div className="flex flex-col">
      <Label>Try saying</Label>
      <div className="flex flex-wrap gap-2">
        {TRY_SAYING.map((line) => (
          <span
            key={line}
            className="flex items-center gap-1.5 rounded-full bg-white/6 px-3 py-1.5 text-white/80"
          >
            <MicIcon size={12} />
            <Text variant="small">"{line}"</Text>
          </span>
        ))}
      </div>
    </div>
  )
}

export function HomeView(props: HomeProps) {
  const made = props.made.filter((view) => view.parts.length > 0).reverse()
  const running = props.cards.filter((card) => !isFinished(card))
  const [latest, ...older] = made
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 pt-5 pb-3">
      <div className="flex flex-col gap-1.5 pb-5">
        <Text as="h3" variant="heading" tone="strong">
          {greetingFor(new Date().getHours())}
        </Text>
        <Text variant="subtitle" tone="muted" className="font-normal">
          {homeLine(running.length, made.length)}
        </Text>
      </div>
      <div className="grid grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] gap-8">
        <div className="flex flex-col gap-5">
          {latest ? (
            <Latest view={latest} onOpen={() => props.onOpenMade(latest.id)} />
          ) : (
            <Text variant="small" tone="faint">
              Nothing made yet. Ask Bui to compare, summarise or research.
            </Text>
          )}
          <Recent views={older.slice(0, 5)} onOpen={props.onOpenMade} />
        </div>
        <div className="flex flex-col gap-5">
          <TodayFigures made={made.length} cards={props.cards} chat={props.chat} />
          <OnTheGo cards={running} onTab={props.onTab} />
          <LastSaid chat={props.chat} onTab={props.onTab} />
          <TrySaying />
        </div>
      </div>
    </div>
  )
}
