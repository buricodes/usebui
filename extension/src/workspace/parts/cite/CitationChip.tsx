import { useCitations } from './citationsContext'
import { SourcesChip } from './SourcesChip'

export function CitationChip({ ids }: { ids: string[] }) {
  return <SourcesChip citations={useCitations(ids)} />
}
