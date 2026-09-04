import type { TamboRenderInstruction } from './buildComponentContent'

export type WorkspaceBlock =
  | { kind: 'text'; id: string; text: string }
  | { kind: 'component'; id: string; instruction: TamboRenderInstruction }
