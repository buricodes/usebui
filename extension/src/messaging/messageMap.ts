import type { RealtimeTokenResponse } from '@/types/api/models.generated'
import type { BackendResult } from '@/lib/backendError'
import { BUI_OPEN_WELCOME_MESSAGE, type OpenWelcomeRequest } from '@/services/consent/protocol'
import { BUI_TRACK_MESSAGE, type TrackRequest } from '@/services/analytics/protocol'
import {
  BUI_CHAT_MESSAGE,
  BUI_CHAT_REQUEST_MESSAGE,
  type ChatMessage,
  type ChatRequest,
} from '@/services/chat/protocol'
import type { ChatLine } from '@/session/chatLines'
import {
  BUI_CAPTURE_PAGE_MESSAGE,
  type CapturePageRequest,
  type CapturePageResponse,
} from '@/devtools/captureProtocol'
import type { ConversationMemory } from '@/session/conversationMemory'
import type { TaskCard } from '@/execution/fast/taskCards'
import {
  BUI_ACT_ABORT_MESSAGE,
  BUI_ACT_CAPTURE_MESSAGE,
  BUI_ACT_CARDS_MESSAGE,
  BUI_ACT_CARDS_REQUEST_MESSAGE,
  BUI_ACT_CARD_ACTION_MESSAGE,
  BUI_ACT_EVENT_MESSAGE,
  BUI_ACT_HIDE_MESSAGE,
  BUI_ACT_PAUSE_MESSAGE,
  BUI_ACT_READY_MESSAGE,
  BUI_ACT_SHOW_MESSAGE,
  BUI_ACT_START_MESSAGE,
  BUI_ACT_STEP_MESSAGE,
  BUI_ACT_TARGET_CLICK_MESSAGE,
  type ActAbortRequest,
  type ActCapture,
  type ActCaptureRequest,
  type ActCardActionRequest,
  type ActCardsMessage,
  type ActCardsRequest,
  type ActEventMessage,
  type ActHideRequest,
  type ActPauseRequest,
  type ActReadyRequest,
  type ActShowRequest,
  type ActStartRequest,
  type ActStepRequest,
  type ActTargetClickRequest,
} from '@/services/act/protocol'
import {
  BUI_ANNOTATE_ABORT_MESSAGE,
  BUI_ANNOTATE_EVENT_MESSAGE,
  BUI_ANNOTATE_MESSAGE,
  type AnnotateAbortRequest,
  type AnnotateEventMessage,
  type AnnotateMessageRequest,
} from '@/services/annotate/protocol'
import {
  BUI_LIST_CONVERSATIONS_MESSAGE,
  BUI_SAVE_PANEL_MESSAGE,
  type ConversationList,
  type ListConversationsRequest,
  type SavePanelRequest,
} from '@/services/conversations/protocol'
import {
  BUI_PANEL_ABORT_MESSAGE,
  BUI_PANEL_EVENT_MESSAGE,
  BUI_PANEL_MESSAGE,
  type PanelAbortRequest,
  type PanelEventMessage,
  type PanelMessageRequest,
} from '@/services/panel/protocol'
import {
  BUI_HAS_SESSION_MESSAGE,
  BUI_PROFILE_MESSAGE,
  type HasSessionRequest,
  type HasSessionResponse,
  type ProfileRequest,
  type SignedInProfile,
} from '@/services/auth/protocol'
import {
  BUI_DISCOVERY_WORKER_CHECK_MESSAGE,
  BUI_DISCOVERY_WORKER_SNAPSHOT_MESSAGE,
  type DiscoveryWorkerCheckRequest,
  type DiscoveryWorkerSnapshotMessage,
  type WorkerKind,
} from '@/services/discovery/protocol'
import {
  BUI_JOURNEY_PAGE_MESSAGE,
  BUI_JOURNEY_TAKE_MESSAGE,
  type JourneyPageMessage,
  type RecordedJourney,
} from '@/services/journey/protocol'
import {
  BUI_GESTURE_PICTURE_MESSAGE,
  type GesturePictureRequest,
  type GesturePictures,
} from '@/services/gesture/protocol'
import {
  BUI_LOAD_MEMORY_MESSAGE,
  BUI_SAVE_MEMORY_MESSAGE,
  type LoadMemoryRequest,
  type SaveMemoryRequest,
} from '@/services/memory/protocol'
import {
  BUI_RESEARCH_MESSAGE,
  type ResearchedPage,
  type ResearchRequest,
} from '@/services/research/protocol'
import {
  BUI_DELETE_MEMORY_MESSAGE,
  BUI_LIST_MEMORIES_MESSAGE,
  type DeleteMemoryRequest,
  type DeleteMemoryResponse,
  type ListMemoriesRequest,
  type ListMemoriesResponse,
} from '@/services/memories/protocol'
import {
  BUI_TRUSTED_INPUT_MESSAGE,
  type TrustedInputRequest,
  type TrustedInputResult,
} from '@/services/trustedInput/protocol'
import {
  BUI_SIGNED_OUT_NOTICE_MESSAGE,
  BUI_SPEAK_MESSAGE,
  type SignedOutNoticeRequest,
  type SpeakMessageRequest,
  type SpeechPayload,
} from '@/services/speech/protocol'
import {
  BUI_OFFSCREEN_CHIME_MESSAGE,
  BUI_OFFSCREEN_CLIP_ENDED_MESSAGE,
  BUI_OFFSCREEN_ENSURE_MESSAGE,
  BUI_OFFSCREEN_FADE_MESSAGE,
  BUI_OFFSCREEN_PLAY_MESSAGE,
  BUI_OFFSCREEN_STOP_AUDIO_MESSAGE,
  BUI_OFFSCREEN_STREAM_APPEND_MESSAGE,
  BUI_OFFSCREEN_STREAM_START_MESSAGE,
  type ClipReply,
  type OffscreenChimeMessage,
  type OffscreenClipEndedMessage,
  type OffscreenPlayMessage,
  type OffscreenStopAudioMessage,
  type OffscreenStreamAppendMessage,
  type OffscreenStreamStartMessage,
  type StreamReply,
} from '@/offscreen/protocol'
import {
  BUI_MIC_RECORDED_MESSAGE,
  BUI_MIC_START_MESSAGE,
  BUI_MIC_STATE_MESSAGE,
  BUI_MIC_STATUS_MESSAGE,
  BUI_MIC_STOP_MESSAGE,
  BUI_STT_TOKEN_MESSAGE,
  type MicRecordedMessage,
  type MicStartMessage,
  type MicStartReply,
  type MicStateMessage,
  type MicStatus,
} from '@/services/voice/protocol'
import {
  BUI_OFFSCREEN_FINISHED_MESSAGE,
  BUI_OFFSCREEN_HEARTBEAT_MESSAGE,
  BUI_OFFSCREEN_START_MESSAGE,
  BUI_OFFSCREEN_STATUS_MESSAGE,
  BUI_OFFSCREEN_STOP_MESSAGE,
  type OffscreenFinishedMessage,
  type OffscreenStartMessage,
} from '@/offscreen/protocol'

type Bare<K extends string> = { type: K }
type Entry<Request, Response = void> = { request: Request; response: Response }
type Ack = { ok: boolean }

interface MessageMap {
  [BUI_SAVE_MEMORY_MESSAGE]: Entry<SaveMemoryRequest>
  [BUI_LOAD_MEMORY_MESSAGE]: Entry<LoadMemoryRequest, ConversationMemory | null>

  [BUI_HAS_SESSION_MESSAGE]: Entry<HasSessionRequest, HasSessionResponse>
  [BUI_PROFILE_MESSAGE]: Entry<ProfileRequest, SignedInProfile | null>
  [BUI_GESTURE_PICTURE_MESSAGE]: Entry<GesturePictureRequest, GesturePictures | null>
  [BUI_LIST_MEMORIES_MESSAGE]: Entry<ListMemoriesRequest, ListMemoriesResponse>
  [BUI_DELETE_MEMORY_MESSAGE]: Entry<DeleteMemoryRequest, DeleteMemoryResponse>
  [BUI_SPEAK_MESSAGE]: Entry<SpeakMessageRequest, BackendResult<SpeechPayload>>
  [BUI_TRUSTED_INPUT_MESSAGE]: Entry<TrustedInputRequest, TrustedInputResult>
  [BUI_RESEARCH_MESSAGE]: Entry<ResearchRequest, ResearchedPage[]>
  [BUI_SIGNED_OUT_NOTICE_MESSAGE]: Entry<SignedOutNoticeRequest, BackendResult<SpeechPayload>>
  [BUI_OPEN_WELCOME_MESSAGE]: Entry<OpenWelcomeRequest>
  [BUI_TRACK_MESSAGE]: Entry<TrackRequest>

  [BUI_ACT_START_MESSAGE]: Entry<ActStartRequest, boolean>
  [BUI_ACT_ABORT_MESSAGE]: Entry<ActAbortRequest>
  [BUI_ACT_EVENT_MESSAGE]: Entry<ActEventMessage>
  [BUI_ACT_CAPTURE_MESSAGE]: Entry<ActCaptureRequest, ActCapture>
  [BUI_ACT_STEP_MESSAGE]: Entry<ActStepRequest, string>
  [BUI_ACT_READY_MESSAGE]: Entry<ActReadyRequest, boolean>
  [BUI_ACT_HIDE_MESSAGE]: Entry<ActHideRequest, boolean>
  [BUI_ACT_SHOW_MESSAGE]: Entry<ActShowRequest>
  [BUI_ACT_PAUSE_MESSAGE]: Entry<ActPauseRequest>
  [BUI_ACT_TARGET_CLICK_MESSAGE]: Entry<ActTargetClickRequest>
  [BUI_ACT_CARDS_MESSAGE]: Entry<ActCardsMessage>
  [BUI_ACT_CARDS_REQUEST_MESSAGE]: Entry<ActCardsRequest, TaskCard[]>
  [BUI_ACT_CARD_ACTION_MESSAGE]: Entry<ActCardActionRequest>

  [BUI_CHAT_MESSAGE]: Entry<ChatMessage>
  [BUI_CHAT_REQUEST_MESSAGE]: Entry<ChatRequest, ChatLine[]>

  [BUI_ANNOTATE_MESSAGE]: Entry<AnnotateMessageRequest, boolean>
  [BUI_ANNOTATE_ABORT_MESSAGE]: Entry<AnnotateAbortRequest>
  [BUI_ANNOTATE_EVENT_MESSAGE]: Entry<AnnotateEventMessage>

  [BUI_PANEL_MESSAGE]: Entry<PanelMessageRequest, boolean>
  [BUI_SAVE_PANEL_MESSAGE]: Entry<SavePanelRequest>
  [BUI_LIST_CONVERSATIONS_MESSAGE]: Entry<ListConversationsRequest, ConversationList>
  [BUI_PANEL_ABORT_MESSAGE]: Entry<PanelAbortRequest>
  [BUI_PANEL_EVENT_MESSAGE]: Entry<PanelEventMessage>

  [BUI_DISCOVERY_WORKER_CHECK_MESSAGE]: Entry<DiscoveryWorkerCheckRequest, WorkerKind>
  [BUI_DISCOVERY_WORKER_SNAPSHOT_MESSAGE]: Entry<DiscoveryWorkerSnapshotMessage>

  [BUI_JOURNEY_PAGE_MESSAGE]: Entry<JourneyPageMessage>
  [BUI_JOURNEY_TAKE_MESSAGE]: Entry<Bare<typeof BUI_JOURNEY_TAKE_MESSAGE>, RecordedJourney>

  [BUI_MIC_START_MESSAGE]: Entry<MicStartMessage, MicStartReply>
  [BUI_MIC_STOP_MESSAGE]: Entry<Bare<typeof BUI_MIC_STOP_MESSAGE>, MicStatus>
  [BUI_MIC_STATUS_MESSAGE]: Entry<Bare<typeof BUI_MIC_STATUS_MESSAGE>, MicStatus>
  [BUI_MIC_STATE_MESSAGE]: Entry<MicStateMessage>
  [BUI_MIC_RECORDED_MESSAGE]: Entry<MicRecordedMessage>
  [BUI_STT_TOKEN_MESSAGE]: Entry<
    Bare<typeof BUI_STT_TOKEN_MESSAGE>,
    BackendResult<Partial<RealtimeTokenResponse> | undefined>
  >
  [BUI_OFFSCREEN_START_MESSAGE]: Entry<OffscreenStartMessage, MicStartReply>
  [BUI_OFFSCREEN_STOP_MESSAGE]: Entry<Bare<typeof BUI_OFFSCREEN_STOP_MESSAGE>, MicStatus>
  [BUI_OFFSCREEN_STATUS_MESSAGE]: Entry<Bare<typeof BUI_OFFSCREEN_STATUS_MESSAGE>, MicStatus>
  [BUI_OFFSCREEN_FINISHED_MESSAGE]: Entry<OffscreenFinishedMessage>
  [BUI_OFFSCREEN_HEARTBEAT_MESSAGE]: Entry<Bare<typeof BUI_OFFSCREEN_HEARTBEAT_MESSAGE>>

  [BUI_OFFSCREEN_ENSURE_MESSAGE]: Entry<Bare<typeof BUI_OFFSCREEN_ENSURE_MESSAGE>, Ack>
  [BUI_OFFSCREEN_PLAY_MESSAGE]: Entry<OffscreenPlayMessage, ClipReply>
  [BUI_OFFSCREEN_STOP_AUDIO_MESSAGE]: Entry<OffscreenStopAudioMessage, Ack>
  [BUI_OFFSCREEN_STREAM_START_MESSAGE]: Entry<OffscreenStreamStartMessage, StreamReply>
  [BUI_OFFSCREEN_STREAM_APPEND_MESSAGE]: Entry<OffscreenStreamAppendMessage>
  [BUI_OFFSCREEN_FADE_MESSAGE]: Entry<Bare<typeof BUI_OFFSCREEN_FADE_MESSAGE>, Ack>
  [BUI_OFFSCREEN_CHIME_MESSAGE]: Entry<OffscreenChimeMessage, Ack>
  [BUI_OFFSCREEN_CLIP_ENDED_MESSAGE]: Entry<OffscreenClipEndedMessage>

  [BUI_CAPTURE_PAGE_MESSAGE]: Entry<CapturePageRequest, CapturePageResponse>
}

export type MessageType = keyof MessageMap
export type RequestOf<K extends MessageType> = MessageMap[K]['request']
export type ResponseOf<K extends MessageType> = MessageMap[K]['response']
export type AnyRequest = RequestOf<MessageType>
