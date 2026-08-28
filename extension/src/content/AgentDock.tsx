import { useState } from 'react'

import { buildArtifactDocument } from '@/lib/buildArtifactDocument'
import { pushDebugLogs } from '@/lib/debugLog'
import { AGENT_DOCK_PREVIEW } from '@/lib/env'
import { fetchJobResult } from '@/services/agentJobs/agentJobClient'
import { AGENT_NAMES } from '@/session/agentJob'
import type { AgentJob, AgentName, CompletedAgentJob } from '@/session/agentJob'

const CHEVRON_ICON_PATH =
  'M12 15.6 5.6 9.2a1.2 1.2 0 0 1 1.7-1.7L12 12.2l4.7-4.7a1.2 1.2 0 0 1 1.7 1.7L12 15.6Z'

const TASK_TYPE_LABELS: Record<string, string> = {
  download_markdown: 'Downloading this page as markdown',
}

function describeTaskType(taskType: string): string {
  return (
    TASK_TYPE_LABELS[taskType] ??
    taskType
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
  )
}

const STAGE_LABELS: Record<string, string> = {
  converting: 'Converting the page to markdown',
}

function describeStage(stage: string): string {
  return (
    STAGE_LABELS[stage] ??
    stage
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
  )
}

const JOB_ERROR_LABELS: Record<string, string> = {
  not_logged_in: "Looks like you'll need to be logged in for that.",
}

function describeJobError(error: string): string {
  return JOB_ERROR_LABELS[error] ?? "That didn't work out."
}

type AgentConfig = {
  pillBg: string
  pillText: string
  cardBg: string
  cardGlow: string
  dockBg: string
  dockBorder: string
  dockColor: string
  dockGlow: string
  underline: string
  underlineGlow: string
  iconPath: string
}

const AGENT_CONFIG: Record<AgentName, AgentConfig> = {
  Wren: {
    pillBg: 'rgba(5,213,75,.14)',
    pillText: '#3DDB75',
    cardBg: '#0D2115',
    cardGlow: 'rgba(5,213,75,.16)',
    dockBg: 'rgba(15,45,27,.9)',
    dockBorder: '#18A02D',
    dockColor: '#3DDB75',
    dockGlow: 'rgba(5,213,75,.45)',
    underline: '#05D54B',
    underlineGlow: 'rgba(5,213,75,.9)',
    iconPath:
      'M12 2c3.6 0 6.5 2.9 6.5 6.5 0 1.5-.5 2.9-1.4 4l1.4 5.6c.2.9-.7 1.6-1.5 1.2L12 17l-5 2.3c-.8.4-1.7-.3-1.5-1.2l1.4-5.6A6.4 6.4 0 0 1 5.5 8.5C5.5 4.9 8.4 2 12 2Zm-2.6 5a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2Zm5.2 0a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2Z',
  },
  Fig: {
    pillBg: 'rgba(31,118,255,.14)',
    pillText: '#4790FF',
    cardBg: '#0D1A2B',
    cardGlow: 'rgba(31,118,255,.14)',
    dockBg: 'rgba(14,35,64,.9)',
    dockBorder: '#2F5DA3',
    dockColor: '#4790FF',
    dockGlow: 'rgba(31,118,255,.45)',
    underline: '#1F76FF',
    underlineGlow: 'rgba(31,118,255,.9)',
    iconPath:
      'M6.4 2.6 8.6 4.5a8.7 8.7 0 0 1 6.8 0l2.2-1.9c.7-.6 1.7 0 1.5.9l-.7 3A6.9 6.9 0 0 1 20 10.6c0 5-3.6 8.4-8 8.4s-8-3.4-8-8.4c0-1.5.4-2.9 1.2-4.1l-.7-3c-.2-.9.8-1.5 1.5-.9h.4ZM9 8.2a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm6 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm-3 5.6-1.6 1.8h3.2L12 13.8Z',
  },
  Moss: {
    pillBg: 'rgba(245,165,36,.16)',
    pillText: '#F5A524',
    cardBg: '#241A08',
    cardGlow: 'rgba(245,165,36,.14)',
    dockBg: 'rgba(58,38,4,.9)',
    dockBorder: '#B7770A',
    dockColor: '#F5A524',
    dockGlow: 'rgba(245,165,36,.45)',
    underline: '#F5A524',
    underlineGlow: 'rgba(245,165,36,.8)',
    iconPath:
      'M12 1.8a1.4 1.4 0 0 1 1.4 1.4v1.4h2.8A4.8 4.8 0 0 1 21 9.4v6.4a4.8 4.8 0 0 1-4.8 4.8H7.8A4.8 4.8 0 0 1 3 15.8V9.4a4.8 4.8 0 0 1 4.8-4.8h2.8V3.2A1.4 1.4 0 0 1 12 1.8ZM8.8 9.8a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm6.4 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM9.4 16.4a1 1 0 0 0 0 2h5.2a1 1 0 0 0 0-2H9.4Z',
  },
  Ash: {
    pillBg: 'rgba(255,149,0,.16)',
    pillText: '#FF9500',
    cardBg: '#241704',
    cardGlow: 'rgba(255,149,0,.12)',
    dockBg: 'rgba(58,33,0,.9)',
    dockBorder: '#FF9500',
    dockColor: '#FF9500',
    dockGlow: 'rgba(255,140,0,.4)',
    underline: '#FF9500',
    underlineGlow: 'rgba(255,149,0,.9)',
    iconPath:
      'M12 2.4c4.4 0 8 3.6 8 8v9.4c0 1-1.1 1.5-1.9.9l-1.8-1.4-1.8 1.4c-.4.3-1 .3-1.4 0L12 19.5l-1.1.9c-.4.3-1 .3-1.4 0l-1.8-1.4-1.8 1.4c-.8.6-1.9.1-1.9-.9v-9.4c0-4.4 3.6-8 8-8Zm-3.1 6a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 0 0 0-4.2Zm6.2 0a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 0 0 0-4.2Z',
  },
  Sable: {
    pillBg: 'rgba(253,219,0,.16)',
    pillText: '#FDDB00',
    cardBg: '#201D06',
    cardGlow: 'rgba(253,219,0,.1)',
    dockBg: 'rgba(51,45,0,.9)',
    dockBorder: '#B7770A',
    dockColor: '#FDDB00',
    dockGlow: 'rgba(253,219,0,.35)',
    underline: '#FDDB00',
    underlineGlow: 'rgba(253,219,0,.9)',
    iconPath:
      'M12 2.4 19.6 6v6.2c0 4-3.2 7.4-7.6 9.4-4.4-2-7.6-5.4-7.6-9.4V6L12 2.4ZM9.2 9.4a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8Zm5.6 0a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8Zm-5.1 6.2a1 1 0 0 0-.7 1.7c.8.8 1.8 1.2 3 1.2s2.2-.4 3-1.2a1 1 0 0 0-1.4-1.4c-.4.4-1 .6-1.6.6s-1.2-.2-1.6-.6a1 1 0 0 0-.7-.3Z',
  },
}

type AgentDockProps = {
  activeJobs: AgentJob[]
  completedJobs: CompletedAgentJob[]
  onDeliverJob: (jobId: number) => void
}

async function downloadJobResult(job: CompletedAgentJob): Promise<boolean> {
  const response = await fetchJobResult(job.jobId)
  if (response.kind !== 'succeeded') {
    pushDebugLogs([`[agentJobs] download not ready: ${JSON.stringify(response)}`])
    return false
  }

  const markdown = response.result.markdown
  const isMarkdown = typeof markdown === 'string'
  const summary = typeof response.result.summary === 'string' ? response.result.summary : undefined

  const { content, extension, mimeType } = isMarkdown
    ? {
        content: buildArtifactDocument({
          eyebrow: `Bui · ${describeTaskType(response.jobType)}`,
          markdown,
          fallbackTitle: describeTaskType(response.jobType),
          summary,
        }),
        extension: 'html',
        mimeType: 'text/html',
      }
    : {
        content: JSON.stringify(response.result, null, 2),
        extension: 'json',
        mimeType: 'application/json',
      }

  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)

  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `bui-${response.jobType}-${job.jobId}.${extension}`
  anchor.click()
  URL.revokeObjectURL(url)
  return true
}

export function AgentDock({ activeJobs, completedJobs, onDeliverJob }: AgentDockProps) {
  const [hovered, setHovered] = useState<AgentName | null>(null)
  const [showDetails, setShowDetails] = useState(false)

  function focusAgent(name: AgentName) {
    setHovered((current) => {
      if (current !== name) setShowDetails(false)
      return name
    })
  }

  const activeAgents = activeJobs.map((job) => job.agentName)
  const completedAgents = completedJobs.map((job) => job.agentName)
  const shown = AGENT_DOCK_PREVIEW
    ? AGENT_NAMES
    : AGENT_NAMES.filter((name) => activeAgents.includes(name) || completedAgents.includes(name))

  if (shown.length === 0) return null

  const hoveredConfig = hovered ? AGENT_CONFIG[hovered] : null
  const hoveredJob = hovered ? activeJobs.find((job) => job.agentName === hovered) : undefined
  const hoveredIsRunning = hoveredJob !== undefined
  const hoveredCompleted = hovered
    ? completedJobs.find((job) => job.agentName === hovered)
    : undefined

  function handleDockMouseLeave() {
    setHovered((current) => {
      if (current && completedJobs.some((job) => job.agentName === current)) return current
      return null
    })
  }

  function handleCloseCard() {
    if (hoveredCompleted) onDeliverJob(hoveredCompleted.jobId)
    setHovered(null)
  }

  async function handleDownloadClick(job: CompletedAgentJob) {
    const downloaded = await downloadJobResult(job)
    if (downloaded) onDeliverJob(job.jobId)
  }

  return (
    <div className="bui-agent-dock" onMouseLeave={handleDockMouseLeave}>
      <div className="bui-agent-dock-row">
        {shown.map((name) => {
          const config = AGENT_CONFIG[name]
          return (
            <button
              key={name}
              type="button"
              className="bui-agent-dock-icon"
              title={name}
              onMouseEnter={() => focusAgent(name)}
              onFocus={() => focusAgent(name)}
            >
              <span
                className="bui-agent-dock-icon-inner"
                style={{
                  background: config.dockBg,
                  borderColor: config.dockBorder,
                  color: config.dockColor,
                  boxShadow: `0 0 14px ${config.dockGlow}`,
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <path d={config.iconPath} />
                </svg>
              </span>
              {hovered === name && (
                <span
                  className="bui-agent-dock-underline"
                  style={{
                    background: config.underline,
                    boxShadow: `0 0 8px ${config.underlineGlow}`,
                  }}
                />
              )}
            </button>
          )
        })}
      </div>
      {hovered && hoveredConfig && (
        <div
          className="bui-agent-card"
          data-state={hoveredIsRunning ? 'running' : hoveredCompleted ? 'ready' : 'idle'}
          style={{
            background: hoveredConfig.cardBg,
            boxShadow: `0 14px 32px rgba(0,0,0,.5), 0 0 22px ${
              hoveredCompleted ? hoveredConfig.underlineGlow : hoveredConfig.cardGlow
            }`,
          }}
        >
          <div className="bui-agent-card-header">
            <span className="bui-agent-card-name">{hovered}</span>
            <span
              className="bui-agent-status-pill"
              data-state={hoveredIsRunning ? 'running' : hoveredCompleted ? 'ready' : 'idle'}
              style={{ background: hoveredConfig.pillBg, color: hoveredConfig.pillText }}
            >
              {hoveredIsRunning ? 'Running' : hoveredCompleted ? 'Ready' : 'Idle'}
            </span>
            <button
              type="button"
              className="bui-agent-card-close"
              onClick={handleCloseCard}
              aria-label={`Close ${hovered}`}
            >
              &times;
            </button>
          </div>
          <div className="bui-agent-card-message">
            <span className="bui-agent-card-arrow">&rarr;</span>
            <span>
              {hoveredJob
                ? hoveredJob.stage
                  ? describeStage(hoveredJob.stage)
                  : describeTaskType(hoveredJob.taskType)
                : hoveredCompleted
                  ? hoveredCompleted.error
                    ? describeJobError(hoveredCompleted.error)
                    : (hoveredCompleted.summary ?? 'Finished, ready to download.')
                  : 'Ready for the next request.'}
            </span>
          </div>
          <div className="bui-agent-progress-track">
            <div
              className="bui-agent-progress-fill"
              data-state={hoveredIsRunning ? 'running' : hoveredCompleted ? 'ready' : 'idle'}
              style={{
                background: hoveredIsRunning
                  ? hoveredConfig.underline
                  : hoveredCompleted
                    ? hoveredConfig.underline
                    : 'rgba(255,255,255,.35)',
              }}
            />
          </div>
          {hoveredCompleted && !hoveredCompleted.error && (
            <button
              type="button"
              className="bui-agent-download-button"
              style={{ background: hoveredConfig.underline }}
              onClick={() => handleDownloadClick(hoveredCompleted)}
            >
              Download
            </button>
          )}
          <button
            type="button"
            className="bui-agent-details-toggle"
            data-open={showDetails}
            onClick={() => setShowDetails((open) => !open)}
          >
            Details
            <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
              <path d={CHEVRON_ICON_PATH} />
            </svg>
          </button>
          {showDetails && (
            <div className="bui-agent-details">
              <span>
                {hoveredJob
                  ? `Job #${hoveredJob.jobId}: ${describeTaskType(hoveredJob.taskType)}.${hoveredJob.stage ? ` ${describeStage(hoveredJob.stage)}.` : ''}`
                  : hoveredCompleted
                    ? hoveredCompleted.error
                      ? `Job #${hoveredCompleted.jobId} failed. ${describeJobError(hoveredCompleted.error)}`
                      : `Job #${hoveredCompleted.jobId} finished.${hoveredCompleted.summary ? ` ${hoveredCompleted.summary}` : ''}`
                    : 'No active job right now.'}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
