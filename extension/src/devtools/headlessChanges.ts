import {
  startContextChangeWatcher,
  stopContextChangeWatcher,
} from '@/liveChanges/contextChangeWatcher'
import { finishJourneyRecording, startJourneyRecording } from '@/liveChanges/journeyRecorder'
import type { RecordedTurn } from '@/liveChanges/journeyRecorder'
import type { PageChange } from '@/liveChanges/pageChangeLog'

declare global {
  interface Window {
    __buiChangesStart?: () => void
    __buiChangesStop?: () => PageChange[]
    __buiJourneyStart?: () => void
    __buiJourneyFinish?: () => Promise<RecordedTurn>
  }
}

window.__buiChangesStart = () => startContextChangeWatcher()
window.__buiChangesStop = stopContextChangeWatcher
window.__buiJourneyStart = startJourneyRecording
window.__buiJourneyFinish = finishJourneyRecording
