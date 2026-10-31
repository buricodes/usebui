import type { BackendResult } from '@/lib/backendError'
import { BUI_OPEN_WELCOME_MESSAGE, type OpenWelcomeRequest } from '@/services/consent/protocol'
import {
  BUI_CAPTURE_PAGE_MESSAGE,
  type CapturePageRequest,
  type CapturePageResponse,
} from '@/devtools/captureProtocol'
import type { AgentJob } from '@/session/agentJob'
import type { ConversationMemory } from '@/session/conversationMemory'
import type { StoredPendingReply } from '@/session/pendingReply'
import type { DoingTask } from '@/session/doingTask'
import type { PageSnapshot } from '@/types/discovery'
import {
  BUI_ADD_AGENT_JOB_MESSAGE,
  BUI_FETCH_JOB_RESULT_MESSAGE,
  BUI_LOAD_AGENT_JOBS_MESSAGE,
  BUI_REMOVE_AGENT_JOB_MESSAGE,
  type AddAgentJobRequest,
  type FetchJobResultRequest,
  type JobStatusResponse,
  type LoadAgentJobsRequest,
  type RemoveAgentJobRequest,
} from '@/services/agentJobs/protocol'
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
  BUI_DECIDE_MESSAGE,
  BUI_FILL_PLAN_MESSAGE,
  BUI_GENERATE_CONTENT_MESSAGE,
  BUI_TASK_STEPS_MESSAGE,
  type DecideMessageRequest,
  type DecideResult,
  type FillPlanMessageRequest,
  type FillPlanResponse,
  type GenerateContentMessageRequest,
  type TaskStepsMessageRequest,
  type TaskStepsResponse,
} from '@/services/decide/protocol'
import {
  BUI_DISCOVERY_CANCEL_MESSAGE,
  BUI_DISCOVERY_EVENT_MESSAGE,
  BUI_DISCOVERY_PARSE_MESSAGE,
  BUI_DISCOVERY_START_MESSAGE,
  BUI_DISCOVERY_WORKER_CHECK_MESSAGE,
  BUI_DISCOVERY_WORKER_SNAPSHOT_MESSAGE,
  type DiscoveryCancelRequest,
  type DiscoveryEventMessage,
  type DiscoveryParseRequest,
  type DiscoveryStartRequest,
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
  BUI_LOCATE_MESSAGE,
  type LocateMessageRequest,
  type LocateResult,
} from '@/services/locate/protocol'
import {
  BUI_LOAD_MEMORY_MESSAGE,
  BUI_SAVE_MEMORY_MESSAGE,
  type LoadMemoryRequest,
  type SaveMemoryRequest,
} from '@/services/memory/protocol'
import {
  BUI_LOAD_PENDING_REPLY_MESSAGE,
  BUI_SAVE_PENDING_REPLY_MESSAGE,
  type LoadPendingReplyRequest,
  type SavePendingReplyRequest,
} from '@/services/pendingReply/protocol'
import { BUI_OPEN_URL_MESSAGE, type OpenUrlRequest } from '@/services/tabs/protocol'
import {
  BUI_CLEAR_TASK_MESSAGE,
  BUI_LOAD_TASK_MESSAGE,
  BUI_SAVE_TASK_MESSAGE,
  type ClearTaskRequest,
  type LoadTaskRequest,
  type SaveTaskRequest,
} from '@/services/tasks/protocol'
import {
  BUI_QUIET_CANCEL_MESSAGE,
  BUI_QUIET_RESEARCH_MESSAGE,
  BUI_RESEARCH_MESSAGE,
  BUI_TASK_WORKER_DONE_MESSAGE,
  type QuietCancelRequest,
  type QuietFinding,
  type QuietResearchRequest,
  type ResearchedPage,
  type ResearchRequest,
  type TaskWorkerDoneMessage,
} from '@/services/research/protocol'
import { BUI_TRACE_MESSAGE, type TraceMessageRequest } from '@/services/trace/protocol'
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
  BUI_OFFSCREEN_ENSURE_MESSAGE,
  BUI_OFFSCREEN_FADE_MESSAGE,
  BUI_OFFSCREEN_PLAY_MESSAGE,
  BUI_OFFSCREEN_STOP_AUDIO_MESSAGE,
  type ClipReply,
  type OffscreenChimeMessage,
  type OffscreenPlayMessage,
  type OffscreenStopAudioMessage,
} from '@/offscreen/protocol'
import {
  BUI_TURN_ABORT_MESSAGE,
  BUI_TURN_EVENT_MESSAGE,
  BUI_TURN_MESSAGE,
  type TurnAbortMessageRequest,
  type TurnEventMessage,
  type TurnMessageRequest,
} from '@/services/turn/protocol'
import {
  BUI_MIC_ACTIVITY_MESSAGE,
  BUI_MIC_RECORDED_MESSAGE,
  BUI_MIC_START_MESSAGE,
  BUI_MIC_STATE_MESSAGE,
  BUI_MIC_STATUS_MESSAGE,
  BUI_MIC_STOP_MESSAGE,
  BUI_STT_TOKEN_MESSAGE,
  type MicRecordedMessage,
  type MicStartReply,
  type MicStateMessage,
  type MicStatus,
} from '@/services/voice/protocol'
import {
  BUI_OFFSCREEN_ACTIVITY_MESSAGE,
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
  [BUI_SAVE_TASK_MESSAGE]: Entry<SaveTaskRequest>
  [BUI_LOAD_TASK_MESSAGE]: Entry<LoadTaskRequest, DoingTask | null>
  [BUI_CLEAR_TASK_MESSAGE]: Entry<ClearTaskRequest>
  [BUI_SAVE_MEMORY_MESSAGE]: Entry<SaveMemoryRequest>
  [BUI_LOAD_MEMORY_MESSAGE]: Entry<LoadMemoryRequest, ConversationMemory | null>
  [BUI_SAVE_PENDING_REPLY_MESSAGE]: Entry<SavePendingReplyRequest>
  [BUI_LOAD_PENDING_REPLY_MESSAGE]: Entry<LoadPendingReplyRequest, StoredPendingReply | null>
  [BUI_ADD_AGENT_JOB_MESSAGE]: Entry<AddAgentJobRequest>
  [BUI_LOAD_AGENT_JOBS_MESSAGE]: Entry<LoadAgentJobsRequest, AgentJob[]>
  [BUI_REMOVE_AGENT_JOB_MESSAGE]: Entry<RemoveAgentJobRequest>
  [BUI_FETCH_JOB_RESULT_MESSAGE]: Entry<FetchJobResultRequest, BackendResult<JobStatusResponse>>
  [BUI_OPEN_URL_MESSAGE]: Entry<OpenUrlRequest>

  [BUI_HAS_SESSION_MESSAGE]: Entry<HasSessionRequest, HasSessionResponse>
  [BUI_PROFILE_MESSAGE]: Entry<ProfileRequest, SignedInProfile | null>
  [BUI_DECIDE_MESSAGE]: Entry<DecideMessageRequest, BackendResult<DecideResult>>
  [BUI_GENERATE_CONTENT_MESSAGE]: Entry<GenerateContentMessageRequest, BackendResult<unknown>>
  [BUI_FILL_PLAN_MESSAGE]: Entry<FillPlanMessageRequest, BackendResult<FillPlanResponse>>
  [BUI_TASK_STEPS_MESSAGE]: Entry<TaskStepsMessageRequest, BackendResult<TaskStepsResponse>>
  [BUI_LOCATE_MESSAGE]: Entry<LocateMessageRequest, BackendResult<LocateResult | null>>
  [BUI_GESTURE_PICTURE_MESSAGE]: Entry<GesturePictureRequest, GesturePictures | null>
  [BUI_TRACE_MESSAGE]: Entry<TraceMessageRequest>
  [BUI_LIST_MEMORIES_MESSAGE]: Entry<ListMemoriesRequest, ListMemoriesResponse>
  [BUI_DELETE_MEMORY_MESSAGE]: Entry<DeleteMemoryRequest, DeleteMemoryResponse>
  [BUI_SPEAK_MESSAGE]: Entry<SpeakMessageRequest, BackendResult<SpeechPayload>>
  [BUI_TRUSTED_INPUT_MESSAGE]: Entry<TrustedInputRequest, TrustedInputResult>
  [BUI_RESEARCH_MESSAGE]: Entry<ResearchRequest, ResearchedPage[]>
  [BUI_QUIET_RESEARCH_MESSAGE]: Entry<QuietResearchRequest, QuietFinding[]>
  [BUI_QUIET_CANCEL_MESSAGE]: Entry<QuietCancelRequest>
  [BUI_TASK_WORKER_DONE_MESSAGE]: Entry<TaskWorkerDoneMessage>
  [BUI_SIGNED_OUT_NOTICE_MESSAGE]: Entry<SignedOutNoticeRequest, BackendResult<SpeechPayload>>
  [BUI_OPEN_WELCOME_MESSAGE]: Entry<OpenWelcomeRequest>

  [BUI_TURN_MESSAGE]: Entry<TurnMessageRequest>
  [BUI_TURN_ABORT_MESSAGE]: Entry<TurnAbortMessageRequest>
  [BUI_TURN_EVENT_MESSAGE]: Entry<TurnEventMessage>

  [BUI_ANNOTATE_MESSAGE]: Entry<AnnotateMessageRequest, boolean>
  [BUI_ANNOTATE_ABORT_MESSAGE]: Entry<AnnotateAbortRequest>
  [BUI_ANNOTATE_EVENT_MESSAGE]: Entry<AnnotateEventMessage>

  [BUI_PANEL_MESSAGE]: Entry<PanelMessageRequest, boolean>
  [BUI_SAVE_PANEL_MESSAGE]: Entry<SavePanelRequest>
  [BUI_LIST_CONVERSATIONS_MESSAGE]: Entry<ListConversationsRequest, ConversationList>
  [BUI_PANEL_ABORT_MESSAGE]: Entry<PanelAbortRequest>
  [BUI_PANEL_EVENT_MESSAGE]: Entry<PanelEventMessage>

  [BUI_DISCOVERY_START_MESSAGE]: Entry<DiscoveryStartRequest>
  [BUI_DISCOVERY_CANCEL_MESSAGE]: Entry<DiscoveryCancelRequest>
  [BUI_DISCOVERY_EVENT_MESSAGE]: Entry<DiscoveryEventMessage>
  [BUI_DISCOVERY_PARSE_MESSAGE]: Entry<DiscoveryParseRequest, PageSnapshot | null>
  [BUI_DISCOVERY_WORKER_CHECK_MESSAGE]: Entry<DiscoveryWorkerCheckRequest, WorkerKind>
  [BUI_DISCOVERY_WORKER_SNAPSHOT_MESSAGE]: Entry<DiscoveryWorkerSnapshotMessage>

  [BUI_JOURNEY_PAGE_MESSAGE]: Entry<JourneyPageMessage>
  [BUI_JOURNEY_TAKE_MESSAGE]: Entry<Bare<typeof BUI_JOURNEY_TAKE_MESSAGE>, RecordedJourney>

  [BUI_MIC_START_MESSAGE]: Entry<Bare<typeof BUI_MIC_START_MESSAGE>, MicStartReply>
  [BUI_MIC_STOP_MESSAGE]: Entry<Bare<typeof BUI_MIC_STOP_MESSAGE>, MicStatus>
  [BUI_MIC_STATUS_MESSAGE]: Entry<Bare<typeof BUI_MIC_STATUS_MESSAGE>, MicStatus>
  [BUI_MIC_ACTIVITY_MESSAGE]: Entry<Bare<typeof BUI_MIC_ACTIVITY_MESSAGE>>
  [BUI_MIC_STATE_MESSAGE]: Entry<MicStateMessage>
  [BUI_MIC_RECORDED_MESSAGE]: Entry<MicRecordedMessage>
  [BUI_STT_TOKEN_MESSAGE]: Entry<
    Bare<typeof BUI_STT_TOKEN_MESSAGE>,
    BackendResult<{ token?: string } | undefined>
  >
  [BUI_OFFSCREEN_START_MESSAGE]: Entry<OffscreenStartMessage, MicStartReply>
  [BUI_OFFSCREEN_STOP_MESSAGE]: Entry<Bare<typeof BUI_OFFSCREEN_STOP_MESSAGE>, MicStatus>
  [BUI_OFFSCREEN_STATUS_MESSAGE]: Entry<Bare<typeof BUI_OFFSCREEN_STATUS_MESSAGE>, MicStatus>
  [BUI_OFFSCREEN_ACTIVITY_MESSAGE]: Entry<Bare<typeof BUI_OFFSCREEN_ACTIVITY_MESSAGE>, MicStatus>
  [BUI_OFFSCREEN_FINISHED_MESSAGE]: Entry<OffscreenFinishedMessage>
  [BUI_OFFSCREEN_HEARTBEAT_MESSAGE]: Entry<Bare<typeof BUI_OFFSCREEN_HEARTBEAT_MESSAGE>>

  [BUI_OFFSCREEN_ENSURE_MESSAGE]: Entry<Bare<typeof BUI_OFFSCREEN_ENSURE_MESSAGE>, Ack>
  [BUI_OFFSCREEN_PLAY_MESSAGE]: Entry<OffscreenPlayMessage, ClipReply>
  [BUI_OFFSCREEN_STOP_AUDIO_MESSAGE]: Entry<OffscreenStopAudioMessage, Ack>
  [BUI_OFFSCREEN_FADE_MESSAGE]: Entry<Bare<typeof BUI_OFFSCREEN_FADE_MESSAGE>, Ack>
  [BUI_OFFSCREEN_CHIME_MESSAGE]: Entry<OffscreenChimeMessage, Ack>

  [BUI_CAPTURE_PAGE_MESSAGE]: Entry<CapturePageRequest, CapturePageResponse>
}

export type MessageType = keyof MessageMap
export type RequestOf<K extends MessageType> = MessageMap[K]['request']
export type ResponseOf<K extends MessageType> = MessageMap[K]['response']
export type AnyRequest = RequestOf<MessageType>
