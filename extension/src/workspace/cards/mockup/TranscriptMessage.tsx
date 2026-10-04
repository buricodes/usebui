import type { TranscriptEntry } from '@/types/workspace'

type TranscriptMessageProps = {
  entry: TranscriptEntry
}

export function TranscriptMessage({ entry }: TranscriptMessageProps) {
  const threaded = entry.speaker === 'user'
  const nameColor = entry.speaker === 'assistant' ? '#F5D33F' : 'rgba(255,255,255,.82)'

  return (
    <div className="flex flex-none items-start gap-1.5" style={{ paddingLeft: threaded ? 22 : 0 }}>
      {threaded && <span className="text-[12px] leading-[1.6] font-normal text-white/30">↳</span>}
      <div
        className="flex-1 rounded-2xl px-[13px] py-3"
        style={{
          background:
            entry.speaker === 'assistant' ? 'rgba(255,255,255,.11)' : 'rgba(255,255,255,.05)',
          border: `1px solid rgba(255,255,255,${entry.speaker === 'assistant' ? '.15' : '.09'})`,
        }}
      >
        <div className="flex items-start gap-[9px]">
          <span
            className="grid h-[26px] w-[26px] flex-none place-items-center rounded-full text-[11px] leading-none font-medium text-[#1a1a1a]"
            style={{ background: entry.accentColor }}
          >
            {entry.initial}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex items-center gap-2">
              <span
                className="flex-1 overflow-hidden text-[12.5px] leading-[1.2] font-medium text-ellipsis whitespace-nowrap"
                style={{ color: nameColor }}
              >
                {entry.who}
              </span>
              <span className="text-[11px] leading-none font-normal text-white/35">
                {entry.time}
              </span>
            </div>
            <span className="text-[13px] leading-[1.5] font-normal text-pretty text-white/88">
              {entry.text}
            </span>
            <span className="pt-0.5 text-[11.5px] leading-none font-medium text-white/50">
              {entry.action}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
