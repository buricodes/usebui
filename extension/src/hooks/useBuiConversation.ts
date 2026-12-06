import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'

import { usePermissionPrompts } from '@/hooks/usePermissionPrompts'
import type { PenTrace } from '@/annotation/renderAnnotations'
import type { ActionHandlers } from '@/browser/actions/actionHandlers'
import { useSpeechOutput } from '@/hooks/conversation/useSpeechOutput'
import { usePanel } from '@/hooks/conversation/usePanel'
import { describeVoiceError, isPermissionProblem } from '@/hooks/conversation/voiceErrors'
import { routeHandoff } from '@/hooks/conversation/handoff'
import { useDrawing } from '@/hooks/conversation/useDrawing'
import { fastWordsOf } from '@/hooks/conversation/fastWords'
import { useFastMode } from '@/hooks/conversation/useFastMode'
import { useSessionCheck } from '@/hooks/conversation/useSessionCheck'
import { useMemories } from '@/hooks/conversation/useMemories'
import { announceSignedOut } from '@/hooks/conversation/signedOutNotice'
import { takeGestures } from '@/browser/gesture/pictureForGesture'
import type { Gesture, SpokenActivity } from '@/types/api/models.generated'
import { useVoiceInput } from '@/hooks/useVoiceInput'
import { useVoiceShortcut } from '@/hooks/shortcuts'
import { isVoiceOutage, makeBackendError } from '@/lib/backendError'
import type { BackendError } from '@/lib/backendError'
import { showErrorNotice } from '@/lib/errorNotice'
import {
  cancelJourneyRecording,
  finishJourneyRecording,
  startJourneyRecording,
} from '@/liveChanges/journeyRecorder'
import { spokenActivityOf } from '@/liveChanges/spokenActivity'
import { narrateNoWords } from '@/narration/narrateNoWords'
import { hasSession } from '@/services/auth/authClient'
import { withConsent } from '@/services/consent/consent'
import { unlockAudioContext } from '@/services/speech'
import type { VoiceRecordingEvent, VoiceState, VoiceErrorReason } from '@/services/voice'
import { track } from '@/services/analytics/track'

type BuiConversationHandlers = {
  actions: ActionHandlers
  onTraceCursor?: PenTrace
  onVoiceStateChange?: (state: VoiceState) => void
  onAwaitingSpeechChange?: (waiting: boolean) => void
  onSpeakingChange?: (speaking: boolean) => void
  onAudioErrorChange?: (hasError: boolean) => void
  gesturesRef: RefObject<Gesture[]>
}

type TurnOrigin =
  { kind: 'voice'; recording: VoiceRecordingEvent } | { kind: 'typed'; text: string }

type Speech = ReturnType<typeof useSpeechOutput>

function voiceErrorHandler(speech: Speech, onSpeakingChange?: (speaking: boolean) => void) {
  return (reason: VoiceErrorReason) => {
    const message = describeVoiceError(reason)
    if (!message) {
      speech.stopAllAudio()
      speech.setIsAwaitingSpeech(false)
      onSpeakingChange?.(false)
      return
    }
    showErrorNotice(
      makeBackendError('microphone', {
        message,
        retryable: !isPermissionProblem(reason),
        detail: reason,
      }),
    )
    speech.speakAndClearOnFinish(message)
  }
}

function followJourney(recordingRef: { current: boolean }, state: VoiceState) {
  if (state === 'listening') {
    recordingRef.current = true
    startJourneyRecording()
  } else if ((state === 'idle' || state === 'error') && recordingRef.current) {
    recordingRef.current = false
    cancelJourneyRecording()
  }
}

function failTurn(speech: Speech, error: BackendError) {
  showErrorNotice(error)
  if (!isVoiceOutage(error)) speech.speakAndClearOnFinish(error.message)
}

function sayNoWords(speech: Speech, finishVoice: (() => void) | null) {
  track('no_words_heard')
  finishVoice?.()
  speech.speakAndClearOnFinish(narrateNoWords())
}

async function recordTurnActivity(
  origin: TurnOrigin,
  recordingRef: { current: boolean },
): Promise<SpokenActivity | undefined> {
  if (origin.kind !== 'voice' || !recordingRef.current) return undefined
  recordingRef.current = false
  return spokenActivityOf(await finishJourneyRecording())
}

export function useBuiConversation(handlers: BuiConversationHandlers) {
  const { actions, onTraceCursor, onSpeakingChange } = handlers
  const [isUnauthenticated, setIsUnauthenticated] = useState(false)
  const voiceFinishRef = useRef<(() => void) | null>(null)
  const isRecordingJourneyRef = useRef(false)
  const talkKeysHeldRef = useRef(false)
  const lastSignedOutNoticeRef = useRef(0)

  const speech = useSpeechOutput(handlers)
  const drawing = useDrawing(speech.enqueueSpeech, onTraceCursor)
  usePermissionPrompts(speech.speakAndClearOnFinish)
  const panel = usePanel(showErrorNotice)
  const memories = useMemories()

  const fast = useFastMode({
    actions: () => actions,
    trace: (points, durationMs) => onTraceCursor?.(points, durationMs),
    gestures: () => takeGestures(handlers.gesturesRef),
    onStarted: () => voiceFinishRef.current?.(),
    onHandoff: (text, kind) => routeHandoff(text, kind, { drawing, panel }),
    onFailed: (error) =>
      error.reason === 'unauthorized' ? onSignedOut() : failTurn(speech, error),
  })

  function startTurn(origin: TurnOrigin) {
    const words = fastWordsOf(origin)
    speech.stopAllAudio()
    if (!words) return sayNoWords(speech, voiceFinishRef.current)
    void recordTurnActivity(origin, isRecordingJourneyRef).then((activity) =>
      fast.start(words, activity),
    )
  }

  function onSignedOut() {
    track('signed_out_prompt')
    announceSignedOut({
      lastSpokenAt: lastSignedOutNoticeRef,
      markSignedOut: () => setIsUnauthenticated(true),
      enqueueClip: speech.enqueueClip,
    })
  }

  useSessionCheck(setIsUnauthenticated)

  const voice = useVoiceInput({
    onRecording: (recording) => startTurn({ kind: 'voice', recording }),
    onError: voiceErrorHandler(speech, onSpeakingChange),
    onStateChange: (nextState) => {
      followJourney(isRecordingJourneyRef, nextState)
      fast.onVoice(nextState === 'listening')
      handlers.onVoiceStateChange?.(nextState)
    },
  })

  useEffect(() => {
    voiceFinishRef.current = voice.finishTurn
  }, [voice.finishTurn])

  async function startListening() {
    unlockAudioContext()
    if (voice.state === 'listening') return
    if (!(await hasSession())) return onSignedOut()
    setIsUnauthenticated(false)
    speech.stopAllAudio()
    onSpeakingChange?.(false)
    fast.hush()
    drawing.abort()
    if (!talkKeysHeldRef.current) return
    await voice.start()
    if (!talkKeysHeldRef.current) voice.stop()
  }

  useVoiceShortcut({
    onPress: () => {
      track('talk_pressed')
      talkKeysHeldRef.current = true
      withConsent(startListening)()
    },
    onRelease: () => {
      talkKeysHeldRef.current = false
      voice.stop()
    },
  })

  return {
    isUnauthenticated,
    fastCursorLook: fast.cursorLook,
    panel,
    memories,
    askFromPanel: (text: string) => {
      track('typed_question')
      withConsent(() => startTurn({ kind: 'typed', text }))()
    },
    speakText: speech.speakAndClearOnFinish,
  }
}
