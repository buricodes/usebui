import { Button, Text } from '../kit'
import { PanelActions } from '../PanelActions'
import { PANELS_SECTION, panelRowTarget, sectionTarget } from '../panelPartElement'
import type { PanelView } from '../panelRun'
import { PanelFlow } from '../parts/PanelFlow'
import { PanelSkeleton, TrailingSkeleton } from '../parts/PanelSkeleton'
import { MadeIcon } from './boxIcons'
import { PanelKindIcon } from './PanelKindIcon'
import { panelTitle } from './panelTitle'
import { SourceChips } from './SourceChips'

export type MadeProps = {
  active: PanelView
  kept: PanelView[]
  onPick: (id: string) => void
  onAsk: (text: string) => void
  onSpeak: (text: string) => void
  onRegenerate: () => void
}

function Rail({ active, kept, onPick }: Pick<MadeProps, 'active' | 'kept' | 'onPick'>) {
  return (
    <div
      data-bui-target={sectionTarget(PANELS_SECTION)}
      className="flex w-16 flex-none flex-col items-center gap-1.5 overflow-y-auto border-l border-solid border-white/8 py-5"
    >
      {[...kept].reverse().map((view) => {
        const chosen = view.id === active.id
        return (
          <Button
            key={view.id}
            variant="bare"
            data-bui-target={panelRowTarget(view.id)}
            title={panelTitle(view.parts, view.goal)}
            aria-label={panelTitle(view.parts, view.goal)}
            onClick={() => onPick(view.id)}
            className={`relative grid h-10 w-full flex-none cursor-pointer place-items-center border-none bg-transparent ${chosen ? 'text-white' : 'text-white/35 hover:text-white/75'}`}
          >
            {chosen && (
              <span className="absolute top-2 bottom-2 left-0 w-[2px] rounded-full bg-white" />
            )}
            <PanelKindIcon parts={view.parts} />
          </Button>
        )
      })}
    </div>
  )
}

function Body(props: MadeProps) {
  const { active } = props
  if (active.parts.length === 0 && active.status === 'building' && !active.pending) {
    return <PanelSkeleton goal={active.goal} activity={active.activity} />
  }
  if (active.parts.length === 0 && !active.pending) {
    return (
      <>
        <Text as="p" variant="body" tone="muted">
          Couldn't put that together. Ask again, or press regenerate.
        </Text>
        <PanelActions view={active} onSpeak={props.onSpeak} onRegenerate={props.onRegenerate} />
      </>
    )
  }
  return (
    <>
      <PanelFlow
        parts={active.parts}
        citations={active.citations}
        pending={active.pending}
        onAsk={props.onAsk}
      />
      {active.status === 'failed' && (
        <Text as="p" variant="small" tone="muted" className="mt-4">
          This stopped partway. Press regenerate to try again.
        </Text>
      )}
      {active.status === 'building' && !active.pending && (
        <div className="mt-4">
          <TrailingSkeleton activity={active.activity} />
        </div>
      )}
      <PanelActions view={active} onSpeak={props.onSpeak} onRegenerate={props.onRegenerate} />
    </>
  )
}

function Working({ activity }: { activity?: string }) {
  return (
    <div className="flex items-center gap-2.5 pb-3">
      <span className="flex gap-1">
        {[0, 1, 2].map((dot) => (
          <span
            key={dot}
            className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#ff9061]"
            style={{ animationDelay: `${dot * 180}ms` }}
          />
        ))}
      </span>
      <Text variant="small" className="text-[#ffb38a]">
        {activity ?? 'Putting it together…'}
      </Text>
    </div>
  )
}

function sourceLine(view: PanelView): string {
  const where = view.source.host || view.source.title
  return where ? `Bui · ${where}` : 'Bui'
}

export function MadeView(props: MadeProps) {
  const { active } = props
  const empty = props.kept.every((view) => view.parts.length === 0 && view.status !== 'building')
  if (empty) return <MadeEmpty />
  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col overflow-y-auto px-6 pt-5 pb-4">
        <Text variant="meta" tone="faint">
          {sourceLine(active)}
        </Text>
        <Text as="h3" variant="heading" tone="strong" className="pt-1.5 pb-3">
          {panelTitle(active.parts, active.goal)}
        </Text>
        {active.status === 'building' && <Working activity={active.activity} />}
        <SourceChips
          citations={[...active.read, ...active.web]}
          reading={active.status === 'building'}
        />
        <Body {...props} />
      </div>
      <Rail active={active} kept={props.kept} onPick={props.onPick} />
    </div>
  )
}

function MadeEmpty() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-10 text-center text-white/45">
      <MadeIcon size={26} />
      <Text variant="subtitle" tone="strong">
        Nothing made yet
      </Text>
      <Text variant="small" tone="muted">
        Ask Bui to compare, summarise or research, and it lands here.
      </Text>
      <Text variant="small" tone="soft">
        Try "compare these for me"
      </Text>
    </div>
  )
}
