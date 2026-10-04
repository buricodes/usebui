import { lazy, Suspense, useRef, useState } from 'react'
import { AnimatePresence } from 'motion/react'

import { ClickRipple, Cursor, useCursorTarget, useGestureSketch, useMousePosition } from '@/cursor'
import type { CursorMode } from '@/cursor'
import { useBuiConversation } from '@/hooks/useBuiConversation'
import { useGestureCapture } from '@/hooks/useGestureCapture'
import type { GestureCandidate } from '@/types/api/models.generated'
import { useGestureShortcut, useHoldSpace, usePageMapShortcut } from '@/hooks/shortcuts'
import { useElementActions } from '@/browser/actions/useElementActions'
import { useErrorNotice } from '@/lib/errorNotice'
import { useJevLive } from '@/execution/jevLive'
import type { VoiceState } from '@/services/voice'

import { DiscoveryPanel } from './panels/DiscoveryPanel'
import { JevPanel } from './panels/JevPanel'
import { ErrorNote } from './panels/ErrorNote'

const WorkspacePanel = lazy(() =>
  import('@/workspace/WorkspacePanel').then((module) => ({ default: module.WorkspacePanel })),
)

export function App() {
  const [isThinking, setIsThinking] = useState(true)
  const [voiceState, setVoiceState] = useState<VoiceState>('idle')
  const [isAwaitingSpeech, setIsAwaitingSpeech] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [hasAudioError, setHasAudioError] = useState(false)
  const gestureCandidatesRef = useRef<GestureCandidate[]>([])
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
    pressKeyOn,
    slideElement,
    readRelatedStatus,
  } = useElementActions(moveTo)
  const isGestureHeld = useGestureShortcut()
  const isGestureActive = isGestureHeld && voiceState === 'listening'
  const isBuiQuiet = voiceState === 'idle' && !isThinking && !isAwaitingSpeech && !isSpeaking
  useGestureSketch(x, y, isMouseVisible && isGestureActive, isBuiQuiet)
  useGestureCapture(x, y, isGestureActive, (candidates) => {
    gestureCandidatesRef.current = candidates
  })

  const { isUnauthenticated, workspaceBlocks, isWorkspaceOpen, dismissWorkspace, discovery } =
    useBuiConversation({
      actions: {
        onPointToElement: pointToElement,
        onScrollToElement: scrollToElement,
        onClickElement: clickElement,
        onFillElement: fillElement,
        onPressKey: pressKeyOn,
        onSlide: slideElement,
      },
      onReadRelatedStatus: readRelatedStatus,
      onTraceCursor: trace,
      onThinkingChange: setIsThinking,
      onVoiceStateChange: setVoiceState,
      onAwaitingSpeechChange: setIsAwaitingSpeech,
      onSpeakingChange: setIsSpeaking,
      onAudioErrorChange: setHasAudioError,
      gestureCandidatesRef,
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
          <WorkspacePanel blocks={workspaceBlocks} onDismiss={dismissWorkspace} />
        </Suspense>
      )}
    </>
  )
}
