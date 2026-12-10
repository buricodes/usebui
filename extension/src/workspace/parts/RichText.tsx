import { CitationChip } from './cite/CitationChip'
import { splitCitations, splitLinks, splitStrong } from './textRuns'

function LinkedText({ text }: { text: string }) {
  return (
    <>
      {splitLinks(text).map((run, index) =>
        'url' in run ? (
          <a
            key={index}
            href={run.url}
            target="_blank"
            rel="noreferrer"
            className="[overflow-wrap:anywhere] text-inherit underline decoration-white/30 underline-offset-2 hover:decoration-white"
          >
            {run.label}
          </a>
        ) : (
          <span key={index}>{run.text}</span>
        ),
      )}
    </>
  )
}

function TextRunView({ text }: { text: string }) {
  return (
    <>
      {splitCitations(text).map((run, index) =>
        'cite' in run ? (
          <CitationChip key={index} ids={run.cite} />
        ) : (
          <LinkedText key={index} text={run.text} />
        ),
      )}
    </>
  )
}

export function RichText({ text }: { text: string }) {
  return (
    <>
      {splitStrong(text).map((run, index) =>
        run.strong ? (
          <strong key={index} className="font-bold text-white">
            <TextRunView text={run.text} />
          </strong>
        ) : (
          <TextRunView key={index} text={run.text} />
        ),
      )}
    </>
  )
}
