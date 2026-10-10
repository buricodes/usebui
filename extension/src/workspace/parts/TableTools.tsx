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
    <span className="-mr-2 ml-auto flex flex-none items-center gap-0.5">
      <Button variant="ghost" onClick={() => copyToClipboard(csv(), 'Nothing to copy', 'Copied')}>
        {notice === 'Copied' ? 'Copied' : 'Copy'}
      </Button>
      <Button variant="ghost" onClick={() => downloadFile(csv(), 'text/csv', name)}>
        Download CSV
      </Button>
    </span>
  )
}
