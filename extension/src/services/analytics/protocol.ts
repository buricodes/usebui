export const BUI_TRACK_MESSAGE = 'bui/track'

export type AnalyticsEvent =
  | 'extension_installed'
  | 'extension_updated'
  | 'consent_agreed'
  | 'sign_in_clicked'
  | 'signed_in'
  | 'talk_pressed'
  | 'typed_question'
  | 'no_words_heard'
  | 'box_opened'
  | 'box_closed'
  | 'box_tab_viewed'
  | 'signed_out_prompt'
  | 'helper_action'
  | 'error_shown'

export type AnalyticsProps = Record<string, string | number | boolean>

export type TrackRequest = {
  type: typeof BUI_TRACK_MESSAGE
  event: AnalyticsEvent
  props?: AnalyticsProps
}
