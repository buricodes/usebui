import { useRef, useState } from 'react'

import type { WorkspaceBlock } from '@/workspace/workspaceBlock'

export function useWorkspacePanel() {
  const [blocks, setBlocks] = useState<WorkspaceBlock[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const stagedRef = useRef<Map<string, WorkspaceBlock>>(new Map())

  function stage(block: WorkspaceBlock) {
    stagedRef.current.set(block.id, block)
    setIsOpen(true)
  }

  function reveal(id: string) {
    const staged = stagedRef.current.get(id)
    if (!staged) return
    setBlocks((current) => [...current, staged])
    stagedRef.current.delete(id)
  }

  function clearStaged() {
    stagedRef.current.clear()
  }

  function dismiss() {
    setBlocks([])
    setIsOpen(false)
    clearStaged()
  }

  return { blocks, isOpen, stage, reveal, clearStaged, dismiss }
}
