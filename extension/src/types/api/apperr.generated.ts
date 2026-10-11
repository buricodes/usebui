export const ReasonUnauthorized = 'unauthorized'
export const ReasonInvalidRequest = 'invalid_request'
export const ReasonNotFound = 'not_found'
export const ReasonConflict = 'conflict'
export const ReasonTooLarge = 'too_large'
export const ReasonOutOfCredits = 'out_of_credits'
export const ReasonLimitReached = 'limit_reached'
export const ReasonRateLimited = 'rate_limited'
export const ReasonUpstreamAuth = 'upstream_auth'
export const ReasonBusy = 'busy'
export const ReasonTimeout = 'timeout'
export const ReasonUpstreamUnavailable = 'upstream_unavailable'
export const ReasonCancelled = 'cancelled'
export const ReasonInternal = 'internal'
export type Reason =
  | typeof ReasonUnauthorized
  | typeof ReasonInvalidRequest
  | typeof ReasonNotFound
  | typeof ReasonConflict
  | typeof ReasonTooLarge
  | typeof ReasonOutOfCredits
  | typeof ReasonLimitReached
  | typeof ReasonRateLimited
  | typeof ReasonUpstreamAuth
  | typeof ReasonBusy
  | typeof ReasonTimeout
  | typeof ReasonUpstreamUnavailable
  | typeof ReasonCancelled
  | typeof ReasonInternal
export const ProviderElevenLabs = 'elevenlabs'
export const ProviderAnthropic = 'anthropic'
export const ProviderOpenRouter = 'openrouter'
export type Provider =
  typeof ProviderElevenLabs | typeof ProviderAnthropic | typeof ProviderOpenRouter
export interface Info {
  reason: Reason
  provider?: string
  retryable: boolean
  detail?: string
}
