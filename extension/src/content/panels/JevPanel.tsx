import { Cpu } from 'lucide-react'
import { motion } from 'motion/react'
import type { MotionValue } from 'motion/react'

import type { JevLiveState, JevLiveStep } from '@/execution/jevLive'
import { useCursorAnchor } from '@/cursor'

const PANEL_WIDTH = 380
const RECENT_STEPS = 4

type JevPanelProps = {
  state: JevLiveState | null
  x: MotionValue<number>
  y: MotionValue<number>
}

function Bar({ value, className }: { value: number; className: string }) {
  return (
    <div className="h-[6px] flex-1 overflow-hidden rounded-full bg-white/10">
      <div
        className={`h-full rounded-full ${className}`}
        style={{ width: `${Math.round(Math.min(Math.max(value, 0), 1) * 100)}%` }}
      />
    </div>
  )
}

function score(value: number | undefined): string {
  return value === undefined || value < 0 ? '–' : value.toFixed(2)
}

function headline(state: JevLiveState): string {
  const step = state.steps.length
  switch (state.phase) {
    case 'deciding':
      return `Jev · step ${step + 1} · deciding`
    case 'acting':
      return `Jev · step ${step + 1} · acting`
    case 'settling':
      return `Jev · step ${step} · watching the page`
    default:
      return `Jev · ended: ${state.ending ?? ''}`
  }
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <span className="whitespace-nowrap">
      <span className="text-white/40">{label}</span> {value}
    </span>
  )
}

function StepDetail({ step }: { step: JevLiveStep }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="text-white">
        <span className="font-semibold">{step.action}</span>
        {step.targetLabel && <span className="text-white/80"> “{step.targetLabel}”</span>}
        {step.value && <span className="text-white/60"> ← “{step.value}”</span>}
        {step.fromVision && <span className="ml-1 text-amber-300">(vision)</span>}
      </div>

      {step.top.length > 0 && (
        <div className="flex flex-col gap-1">
          {step.top.map((choice, index) => (
            <div key={`${choice.id}-${index}`} className="flex items-center gap-2">
              <span
                className={[
                  'w-[170px] truncate',
                  index === 0 ? 'text-white' : 'text-white/60',
                ].join(' ')}
              >
                {choice.label || choice.id}
              </span>
              <Bar
                value={choice.probability}
                className={index === 0 ? 'bg-[#4f8cff]' : 'bg-[#4f8cff]/50'}
              />
              <span className="w-8 text-right font-mono text-[11px] text-white/60 tabular-nums">
                {choice.probability.toFixed(2)}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11px] text-white/75 tabular-nums">
        <Metric label="done" value={score(step.goalDone)} />
        <Metric label="last ok" value={score(step.lastStepOk)} />
        <Metric label="stuck" value={score(step.stuck)} />
        <Metric label="blocker" value={step.blocker ?? '–'} />
        {step.stage && <Metric label="stage" value={step.stage} />}
        <Metric label="gate" value={step.gate} />
      </div>

      {step.changes && (
        <div className="text-[11px] text-white/60">
          <div className="text-white/40">
            what changed ({step.changes.length}) · {step.path} · {step.ms} ms
          </div>
          {step.changes.length === 0 && step.tripwires?.length === 0 && (
            <div className="text-amber-300">nothing changed on the page</div>
          )}
          {step.changes.slice(0, 3).map((line, index) => (
            <div key={index} className="truncate">
              • {line}
            </div>
          ))}
          {step.tripwires?.slice(0, 2).map((line, index) => (
            <div key={`t-${index}`} className="truncate text-white/45">
              ◦ {line}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function JevPanel({ state, x, y }: JevPanelProps) {
  const { ref: panelRef, left, top } = useCursorAnchor(x, y, PANEL_WIDTH)
  const current = state?.steps.at(-1)
  const earlier = state ? state.steps.slice(0, -1).slice(-RECENT_STEPS) : []

  return (
    <motion.div
      ref={panelRef}
      className="pointer-events-none fixed top-0 left-0 z-[2147483646] rounded-2xl border border-white/10 bg-[#161618]/95 p-3 font-sans text-[13px] text-white shadow-2xl backdrop-blur-md"
      style={{ x: left, y: top, width: PANEL_WIDTH }}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.12 }}
    >
      <div className="flex items-center gap-2">
        <Cpu className="size-3.5 shrink-0 text-white/55" strokeWidth={2} />
        <div className="min-w-0 flex-1 truncate font-medium">
          {state ? headline(state) : 'Jev · no task yet'}
        </div>
        {state && (
          <span className="shrink-0 font-mono text-[11px] text-white/40 tabular-nums">
            {(((state.endedAt ?? state.updatedAt) - state.startedAt) / 1000).toFixed(1)}s
          </span>
        )}
      </div>

      {!state && (
        <div className="mt-1 text-white/60">Ask Bui to do something, then hold Space to watch.</div>
      )}

      {state && (
        <>
          <div className="mt-1 line-clamp-2 text-white/80">{state.goal}</div>
          {state.userWords && (
            <div className="truncate text-[11px] text-white/45">you said “{state.userWords}”</div>
          )}

          <div className="my-2 h-px bg-white/10" />

          {current ? (
            <StepDetail step={current} />
          ) : (
            <div className="text-white/60">Waiting for Jev's first decision…</div>
          )}

          {earlier.length > 0 && (
            <>
              <div className="my-2 h-px bg-white/10" />
              <div className="flex flex-col gap-0.5 text-[11px] text-white/55">
                {earlier.map((step) => (
                  <div key={step.index} className="truncate">
                    {step.index + 1}. {step.action}{' '}
                    {step.targetLabel ? `“${step.targetLabel}”` : ''} · {step.changes?.length ?? 0}{' '}
                    changes
                  </div>
                ))}
              </div>
            </>
          )}

          {state.notes.length > 0 && (
            <div className="mt-2 flex flex-col gap-0.5 text-[11px] text-amber-300/80">
              {state.notes.slice(-3).map((note, index) => (
                <div key={index} className="truncate">
                  ↺ {note}
                </div>
              ))}
            </div>
          )}

          {state.spoken && (
            <div className="mt-2 truncate text-[11px] text-emerald-300/80">
              Bui said “{state.spoken}”
            </div>
          )}
        </>
      )}
    </motion.div>
  )
}
