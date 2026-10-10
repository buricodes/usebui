import { useState } from 'react'

import { Button, Text, textClass } from '../kit'
import { isNumericColumn, visibleRows } from './tableData'
import type { PartViewProps } from './panelPart'
import { TableTools } from './TableTools'

const CELL = 'px-3 first:pl-0 last:pr-0'

export function TableView({ part }: PartViewProps<'table'>) {
  const [expanded, setExpanded] = useState(false)
  const numeric = part.columns.map((_, index) => isNumericColumn(part.rows, index))
  const align = (index: number) => (numeric[index] ? 'text-right tabular-nums' : 'text-left')
  const { rows, hidden } = visibleRows(part.rows, expanded)

  return (
    <figure className="m-0 flex flex-col gap-2">
      <figcaption className="flex min-h-6 items-center gap-3">
        <Text variant="label" tone="muted">
          {part.caption ?? `${part.rows.length} rows`}
        </Text>
        <TableTools part={part} />
      </figcaption>
      <div className="overflow-x-auto">
        <table className={`w-full border-collapse ${textClass('small')}`}>
          <thead>
            <tr className="border-b border-white/16">
              {part.columns.map((column, index) => (
                <th
                  key={index}
                  className={`${CELL} py-2 font-medium whitespace-nowrap ${textClass('small', 'strong')} ${align(index)}`}
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex} className="border-t border-white/8 hover:bg-white/[.03]">
                {part.columns.map((_, index) => (
                  <td
                    key={index}
                    className={`${CELL} py-2 ${textClass('small', 'body')} ${align(index)}`}
                  >
                    {row[index] ?? ''}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hidden > 0 && (
        <Button variant="outline" onClick={() => setExpanded(true)}>
          Show {hidden} more {hidden === 1 ? 'row' : 'rows'}
        </Button>
      )}
    </figure>
  )
}
