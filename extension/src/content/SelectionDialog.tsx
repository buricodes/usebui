import { useState } from 'react'

type SelectionDialogProps = {
  snippet: string
  onSearch: () => void
  onCopyContent: () => void
  onFindElement: () => void
  onInstruction: (text: string) => void
  onCancel: () => void
}

type OptionKey = 'search' | 'copy' | 'find'

function ClockIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
      <path
        d="M 13.3 14.7 L 14.7 13.3 L 11 9.6 L 11 5 L 9 5 L 9 10.4 L 13.3 14.7 Z M 10 20 C 8.617 20 7.317 19.737 6.1 19.212 C 4.883 18.688 3.825 17.975 2.925 17.075 C 2.025 16.175 1.313 15.117 0.788 13.9 C 0.262 12.683 0 11.383 0 10 C 0 8.617 0.262 7.317 0.788 6.1 C 1.313 4.883 2.025 3.825 2.925 2.925 C 3.825 2.025 4.883 1.313 6.1 0.788 C 7.317 0.262 8.617 0 10 0 C 11.383 0 12.683 0.262 13.9 0.788 C 15.117 1.313 16.175 2.025 17.075 2.925 C 17.975 3.825 18.688 4.883 19.212 6.1 C 19.737 7.317 20 8.617 20 10 C 20 11.383 19.737 12.683 19.212 13.9 C 18.688 15.117 17.975 16.175 17.075 17.075 C 16.175 17.975 15.117 18.688 13.9 19.212 C 12.683 19.737 11.383 20 10 20 Z"
        fill="currentColor"
        transform="matrix(1 0 0 1 2 2)"
      />
    </svg>
  )
}

function SearchIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path
        d="M15.5 14h-.79l-.28-.27a6.5 6.5 0 1 0-.7.7l.27.28v.79l5 5L20.49 19l-5-5Zm-6 0A4.5 4.5 0 1 1 14 9.5 4.5 4.5 0 0 1 9.5 14Z"
        fill="currentColor"
      />
    </svg>
  )
}

function TargetIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path
        d="M12 2a1 1 0 0 1 1 1v2.06A7.002 7.002 0 0 1 18.94 11H21a1 1 0 1 1 0 2h-2.06A7.002 7.002 0 0 1 13 18.94V21a1 1 0 1 1-2 0v-2.06A7.002 7.002 0 0 1 5.06 13H3a1 1 0 1 1 0-2h2.06A7.002 7.002 0 0 1 11 5.06V3a1 1 0 0 1 1-1Zm0 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z"
        fill="currentColor"
      />
    </svg>
  )
}

function CopyIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path
        d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1Zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2Zm0 16H8V7h11v14Z"
        fill="currentColor"
      />
    </svg>
  )
}

const OPTIONS: { key: OptionKey; title: string; description: string; icon: typeof SearchIcon }[] = [
  {
    key: 'search',
    title: 'Search for the information',
    description: 'Let Bui look this up for you',
    icon: SearchIcon,
  },
  {
    key: 'copy',
    title: 'Copy content',
    description: 'Copy the visible text to your clipboard',
    icon: CopyIcon,
  },
  {
    key: 'find',
    title: 'Find element',
    description: 'Grab the actual element from the page',
    icon: TargetIcon,
  },
]

export function SelectionDialog({
  snippet,
  onSearch,
  onCopyContent,
  onFindElement,
  onInstruction,
  onCancel,
}: SelectionDialogProps) {
  const [selectedOption, setSelectedOption] = useState<OptionKey>('search')
  const [instruction, setInstruction] = useState('')

  function handleSubmit() {
    const trimmed = instruction.trim()
    if (trimmed) {
      onInstruction(trimmed)
      return
    }
    if (selectedOption === 'search') onSearch()
    else if (selectedOption === 'copy') onCopyContent()
    else onFindElement()
  }

  return (
    <div className="bui-dialog-overlay">
      <div className="bui-dialog" role="dialog" aria-modal="true">
        <div className="bui-dialog-header">
          <div className="bui-dialog-icon">
            <img src={chrome.runtime.getURL('selection-lookup.gif')} alt="" />
          </div>
          <div className="bui-dialog-heading">
            <span className="bui-dialog-eyebrow">Selection</span>
            <span className="bui-dialog-title">Bui Lookup</span>
            <span className="bui-dialog-subtitle">{snippet}</span>
          </div>
        </div>

        <div className="bui-dialog-body">
          <span className="bui-dialog-body-icon">
            <ClockIcon />
          </span>
          <p className="bui-dialog-body-text">What should Bui do with this selection?</p>
        </div>

        <div className="bui-dialog-options">
          {OPTIONS.map(({ key, title, description, icon: Icon }) => {
            const isActive = selectedOption === key
            return (
              <button
                key={key}
                type="button"
                className={['bui-opt', isActive && 'bui-opt--active'].filter(Boolean).join(' ')}
                onClick={() => setSelectedOption(key)}
              >
                <span className="bui-opt-icon">
                  <Icon />
                </span>
                <span className="bui-opt-copy">
                  <span className="bui-opt-title">{title}</span>
                  <span className="bui-opt-desc">{description}</span>
                </span>
                <span className="bui-radio">
                  <span className="bui-radio-dot" />
                </span>
              </button>
            )
          })}

          <input
            className="bui-dialog-input"
            placeholder="Or type an instruction…"
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
          />
        </div>

        <div className="bui-dialog-actions">
          <button type="button" className="bui-actbtn bui-actbtn--neutral" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="bui-actbtn bui-actbtn--primary" onClick={handleSubmit}>
            Submit
          </button>
        </div>
      </div>
    </div>
  )
}
