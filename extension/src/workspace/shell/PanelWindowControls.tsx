import { Button } from '../kit'

type PanelWindowControlsProps = {
  onClose: () => void
  onMinimize: () => void
  conversationOpen: boolean
  canShowConversation: boolean
  onToggleConversation: () => void
}

export function PanelWindowControls(props: PanelWindowControlsProps) {
  return (
    <div className="flex flex-none items-center gap-2 border-b border-solid border-white/10 bg-white/6 px-4 py-[11px]">
      <Button
        variant="light"
        title="Close"
        aria-label="Close"
        onClick={props.onClose}
        className="bg-[#FF5F57]"
      />
      <Button
        variant="light"
        title="Minimise"
        aria-label="Minimise"
        onClick={props.onMinimize}
        className="bg-[#FEBC2E]"
      />
      <span className="h-3 w-3 rounded-full bg-[#28C840]" />
      {props.canShowConversation && (
        <Button
          variant="ghost"
          className="ml-auto"
          aria-expanded={props.conversationOpen}
          onClick={props.onToggleConversation}
        >
          {props.conversationOpen ? 'Hide conversation' : 'Show conversation'}
        </Button>
      )}
    </div>
  )
}
