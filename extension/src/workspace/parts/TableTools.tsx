import { useClipboardNotice } from '@/hooks/useClipboardNotice'
import type { TablePart } from '@/types/api/models.generated'

import { downloadFile, fileStem } from '../downloadFile'
import { Button } from '../kit'
import { toCsv } from './tableData'

export function TableTools({ part }: { part: TablePart }) {
  const { notice, copyToClipboard } = useClipboardNotice()
  const csv = () => toCsv(part.columns, part.rows)
  const name = `${fileStem(part.caption ?? '', 'table')}.csv`
  return (
    <span className="ml-auto flex flex-none items-center gap-1.5">
      <Button
        variant="chip"
        className="px-2.5 py-1.5"
        onClick={() => copyToClipboard(csv(), 'Nothing to copy', 'Copied')}
      >
        {notice === 'Copied' ? 'Copied' : 'Copy'}
      </Button>
      <Button
        variant="chip"
        className="px-2.5 py-1.5"
        onClick={() => downloadFile(csv(), 'text/csv', name)}
      >
        Sheet
      </Button>
    </span>
  )
}
