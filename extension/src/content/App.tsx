import { lazy, Suspense, useState } from 'react'
import { AnimatePresence } from 'motion/react'

import {
  ClickRipple,
  Cursor,
  CursorTrail,
  useCursorTarget,
  useCursorTrail,
  useMousePosition,
} from '@/cursor'
import type { CursorMode } from '@/cursor'
import { useBuiConversation } from '@/hooks/useBuiConversation'
import { useGestureCapture } from '@/hooks/useGestureCapture'
import type { GestureCandidatePayload } from '@/hooks/useGestureCapture'
import { useGestureShortcut, useHoldSpace, usePageMapShortcut } from '@/hooks/shortcuts'
import { useElementActions } from '@/browser/actions/useElementActions'
import { useErrorNotice } from '@/lib/errorNotice'
import { useJevLive } from '@/execution/jevLive'
import type { VoiceState } from '@/services/voice'

import { DiscoveryPanel } from './panels/DiscoveryPanel'
import { JevPanel } from './panels/JevPanel'
import { ErrorNote } from './panels/ErrorNote'

const TamboRevealPanel = lazy(() =>
  import('@/ai/tambo/TamboRevealPanel').then((module) => ({ default: module.TamboRevealPanel })),
)

export function App() {
  const [isThinking, setIsThinking] = useState(true)
  const [voiceState, setVoiceState] = useState<VoiceState>('idle')
  const [isAwaitingSpeech, setIsAwaitingSpeech] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [hasAudioError, setHasAudioError] = useState(false)
  const [gestureCandidates, setGestureCandidates] = useState<GestureCandidatePayload[]>([])
  const { x, y, isVisible: isMouseVisible } = useMousePosition()
  const { targetX, targetY, isGliding, isDrawing, moveTo, trace } = useCursorTarget(x, y)
  const cursorColor = 'var(--bui-primary)'
  const errorNotice = useErrorNotice()
  const jevState = useJevLive()
  const isSpaceHeld = useHoldSpace()
  usePageMapShortcut()
  const {
    ripple,
    cursorPressed,
    isAnticipating,
    pointToElement,
    scrollToElement,
    clickElement,
    fillElement,
    readRelatedStatus,
  } = useElementActions(moveTo)
  const isGestureHeld = useGestureShortcut()
  const isGestureActive = isGestureHeld && voiceState === 'listening'
  const trailPoints = useCursorTrail(x, y, isMouseVisible && isGestureActive)
  useGestureCapture(x, y, isGestureActive, setGestureCandidates)

  const { isUnauthenticated, workspaceBlocks, isWorkspaceOpen, dismissWorkspace, discovery } =
    useBuiConversation({
      onPointToElement: pointToElement,
      onScrollToElement: scrollToElement,
      onClickElement: clickElement,
      onFillElement: fillElement,
      onReadRelatedStatus: readRelatedStatus,
      onTraceCursor: trace,
      onThinkingChange: setIsThinking,
      onVoiceStateChange: setVoiceState,
      onAwaitingSpeechChange: setIsAwaitingSpeech,
      onSpeakingChange: setIsSpeaking,
      onAudioErrorChange: setHasAudioError,
      gestureCandidates,
      onGestureCandidatesUsed: () => setGestureCandidates([]),
    })

  const cursorMode: CursorMode =
    voiceState === 'listening'
      ? 'listening'
      : isDrawing
        ? 'drawing'
        : isSpeaking
          ? 'speaking'
          : isAwaitingSpeech
            ? 'processing'
            : isUnauthenticated
              ? 'sleeping'
              : 'pointer'

  return (
    <>
      <Cursor
        color={cursorColor}
        x={targetX}
        y={targetY}
        visible={isMouseVisible || isGliding || isThinking || cursorMode !== 'pointer'}
        pressed={cursorPressed}
        anticipating={isAnticipating}
        mode={cursorMode}
        hasAudioError={hasAudioError}
      />
      {ripple && <ClickRipple x={ripple.x} y={ripple.y} color={cursorColor} />}
      <CursorTrail points={trailPoints} color={cursorColor} />
      <AnimatePresence>
        {discovery && (
          <DiscoveryPanel key={discovery.jobId} update={discovery} x={targetX} y={targetY} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {isSpaceHeld && <JevPanel key="jev-panel" state={jevState} x={targetX} y={targetY} />}
      </AnimatePresence>
      {errorNotice && (
        <ErrorNote key={errorNotice.id} notice={errorNotice} x={targetX} y={targetY} />
      )}
      {isWorkspaceOpen && (
        <Suspense fallback={null}>
          <TamboRevealPanel blocks={workspaceBlocks} onDismiss={dismissWorkspace} />
        </Suspense>
      )}
    </>
  )
}
