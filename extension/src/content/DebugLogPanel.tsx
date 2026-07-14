import type { DebugLogEntry } from '@/lib/debugLog'

type DebugLogPanelProps = {
  entries: DebugLogEntry[]
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], { hour12: false })
}

export function DebugLogPanel({ entries }: DebugLogPanelProps) {
  return (
    <div className="bui-debug-log">
      {entries.length === 0 ? (
        <div className="bui-debug-log-empty">
          No logs yet — send a message to see provider activity.
        </div>
      ) : (
        entries.map((entry) => (
          <div key={entry.id} className="bui-debug-log-entry">
            <span className="bui-debug-log-time">{formatTime(entry.timestamp)}</span>
            <span className="bui-debug-log-text">{entry.text}</span>
          </div>
        ))
      )}
    </div>
  )
}
