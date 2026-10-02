import {
  startContextChangeWatcher,
  stopContextChangeWatcher,
} from '@/observation/contextChangeWatcher'
import { finishJourneyRecording, startJourneyRecording } from '@/observation/journeyRecorder'
import type { RecordedTurn } from '@/observation/journeyRecorder'
import type { PageChange } from '@/observation/pageChangeLog'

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
