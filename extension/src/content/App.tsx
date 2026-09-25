import { lazy, Suspense, useState } from 'react'
import { AnimatePresence } from 'motion/react'

import { useBuiConversation } from '@/hooks/useBuiConversation'
import { useCursorTarget } from '@/hooks/useCursorTarget'
import { useCursorTrail } from '@/hooks/useCursorTrail'
import { useGestureCapture } from '@/hooks/useGestureCapture'
import type { GestureCandidatePayload } from '@/hooks/useGestureCapture'
import { useGestureShortcut } from '@/hooks/useGestureShortcut'
import { useElementActions } from '@/browser/actions/useElementActions'
import { useMousePosition } from '@/hooks/useMousePosition'
import type { VoiceState } from '@/services/voice'
import type { TeachStatus } from '@/hooks/useTeachMode'

import { ClickRipple } from './ClickRipple'
import { Cursor } from './Cursor'
import type { CursorMode } from './Cursor'
import { CursorTrail } from './CursorTrail'
import { DiscoveryPanel } from './DiscoveryPanel'

const TamboRevealPanel = lazy(() =>
  import('@/ai/tambo/TamboRevealPanel').then((module) => ({ default: module.TamboRevealPanel })),
)

export function App() {
  const [isThinking, setIsThinking] = useState(true)
  const [voiceState, setVoiceState] = useState<VoiceState>('idle')
  const [isAwaitingSpeech, setIsAwaitingSpeech] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [hasAudioError, setHasAudioError] = useState(false)
  const [teachStatus, setTeachStatus] = useState<TeachStatus>('done')
  const [gestureCandidates, setGestureCandidates] = useState<GestureCandidatePayload[]>([])
  const { x, y, isVisible: isMouseVisible } = useMousePosition()
  const { targetX, targetY, isGliding, isDrawing, moveTo, trace } = useCursorTarget(
    x,
    y,
    isThinking,
  )
  const cursorColor = teachStatus === 'presenting' ? 'var(--bui-teach)' : 'var(--bui-primary)'
  const {
    ripple,
    cursorPressed,
    isAnticipating,
    pointToElement,
    highlightElement,
    scrollToElement,
    clickElement,
    demonstrateClick,
    fillElement,
    autofillFields,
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
      onAutofillFields: autofillFields,
      onReadRelatedStatus: readRelatedStatus,
      onHighlightElement: highlightElement,
      onDemonstrateClick: demonstrateClick,
      onTraceCursor: trace,
      onThinkingChange: setIsThinking,
      onVoiceStateChange: setVoiceState,
      onAwaitingSpeechChange: setIsAwaitingSpeech,
      onSpeakingChange: setIsSpeaking,
      onAudioErrorChange: setHasAudioError,
      onTeachStatusChange: setTeachStatus,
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
        visible={isMouseVisible || isGliding || cursorMode !== 'pointer'}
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
      {isWorkspaceOpen && (
        <Suspense fallback={null}>
          <TamboRevealPanel blocks={workspaceBlocks} onDismiss={dismissWorkspace} />
        </Suspense>
      )}
    </>
  )
}
