import { Component } from 'react'
import type { ReactNode } from 'react'

import { Text } from '../kit'

type PartBoundaryProps = { kind: string; content: unknown; children: ReactNode }

type PartBoundaryState = { failed: boolean; failedOn: unknown }

export class PartBoundary extends Component<PartBoundaryProps, PartBoundaryState> {
  override state: PartBoundaryState = { failed: false, failedOn: undefined }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  static getDerivedStateFromProps(props: PartBoundaryProps, state: PartBoundaryState) {
    if (!state.failed) return { failedOn: props.content }
    return state.failedOn === props.content ? null : { failed: false, failedOn: props.content }
  }

  override componentDidCatch(error: Error) {
    console.warn(`[bui] [panel] ${this.props.kind} part failed to render: ${error.message}`)
  }

  override render() {
    if (this.state.failed) {
      return (
        <Text as="p" variant="small" tone="muted">
          This part couldn't be shown.
        </Text>
      )
    }
    return this.props.children
  }
}
