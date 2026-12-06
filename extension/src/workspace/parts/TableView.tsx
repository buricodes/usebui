import { useState } from 'react'

import type { TablePart } from '@/types/api/models.generated'

import { Button, Text, textClass } from '../kit'
import { isNumericColumn, nextSort, sortRows, visibleRows } from './tableData'
import type { TableSort } from './tableData'
import type { PartViewProps } from './panelPart'
import { RichText } from './RichText'
import { TableTools } from './TableTools'
import { withoutLinks } from './textRuns'

const CELL = 'px-3 first:pl-0 last:pr-0'

type HeaderProps = {
  part: TablePart
  numeric: boolean[]
  sort: TableSort | null
  onSort: (column: number) => void
}

function arrowFor(sort: TableSort | null, column: number): string {
  if (sort?.column !== column) return ''
  return sort.ascending ? ' ↑' : ' ↓'
}

function Header({ part, numeric, sort, onSort }: HeaderProps) {
  return (
    <thead>
      <tr className="border-b border-white/14">
        {part.columns.map((column, index) => (
          <th
            key={index}
            className={`${CELL} py-2 font-normal whitespace-nowrap ${numeric[index] ? 'text-right' : 'text-left'}`}
          >
            <Button
              variant="bare"
              onClick={() => onSort(index)}
              className={`cursor-pointer border-none bg-transparent p-0 ${textClass('meta', sort?.column === index ? 'strong' : 'muted')} hover:text-white`}
            >
              {withoutLinks(column)}
              {arrowFor(sort, index)}
            </Button>
          </th>
        ))}
      </tr>
    </thead>
  )
}

export function TableView({ part }: PartViewProps<'table'>) {
  const [expanded, setExpanded] = useState(false)
  const [sort, setSort] = useState<TableSort | null>(null)
  const numeric = part.columns.map((_, index) => isNumericColumn(part.rows, index))
  const align = (index: number) => (numeric[index] ? 'text-right tabular-nums' : 'text-left')
  const sorted = sortRows(part.rows, sort, sort ? (numeric[sort.column] ?? false) : false)
  const { rows, hidden } = visibleRows(sorted, expanded)

  return (
    <figure className="m-0 flex flex-col gap-2.5">
      <figcaption className="flex min-h-6 items-center gap-3">
        <Text variant="emphasis" tone="strong">
          {part.caption ?? `${part.rows.length} rows`}
        </Text>
        <TableTools part={part} />
      </figcaption>
      <div className="overflow-x-auto">
        <table className={`w-full border-collapse ${textClass('small')}`}>
          <Header
            part={part}
            numeric={numeric}
            sort={sort}
            onSort={(column) => setSort(nextSort(sort, column, numeric[column] ?? false))}
          />
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex} className="border-t border-white/7 hover:bg-white/[.03]">
                {part.columns.map((_, index) => (
                  <td
                    key={index}
                    className={`${CELL} py-2.5 ${textClass('small', index === 0 ? 'strong' : 'body')} ${align(index)}`}
                  >
                    <RichText text={row[index] ?? ''} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {part.rows.length > 1 && (
        <Text variant="meta" tone="faint">
          {part.rows.length} rows · click a heading to sort
        </Text>
      )}
      {hidden > 0 && (
        <Button variant="outline" onClick={() => setExpanded(true)}>
          Show {hidden} more {hidden === 1 ? 'row' : 'rows'}
        </Button>
      )}
    </figure>
  )
}
