import type { TamboComponentContent } from '@tambo-ai/react'

import { pushDebugLogs } from '@/lib/debugLog'

import { tamboComponents } from './registry'

export type TamboRenderInstruction = {
  id: string
  component: string
  data: unknown
  caption?: string
}

export type TamboRenderResult =
  | { ok: true; content: TamboComponentContent }
  | { ok: false; reason: string }

type StandardSchemaIssue = { message: string }

type StandardSchemaResult<T> =
  | { value: T; issues?: undefined }
  | { value?: undefined; issues: readonly StandardSchemaIssue[] }

type StandardSchemaLike<T = unknown> = {
  '~standard': {
    validate: (input: unknown) => StandardSchemaResult<T> | Promise<StandardSchemaResult<T>>
  }
}

function isStandardSchemaLike(schema: unknown): schema is StandardSchemaLike {
  return typeof schema === 'object' && schema !== null && '~standard' in schema
}

export function buildTamboComponentContent(instruction: TamboRenderInstruction): TamboRenderResult {
  const registered = tamboComponents.find((candidate) => candidate.name === instruction.component)

  if (!registered) {
    const reason = `"${instruction.component}" is not a registered Tambo component`
    pushDebugLogs([`[tambo] ${reason}`])
    return { ok: false, reason }
  }

  const schema = registered.propsSchema
  if (!schema) {
    return {
      ok: true,
      content: {
        id: instruction.id,
        type: 'component',
        name: registered.name,
        props: instruction.data,
        streamingState: 'done',
      },
    }
  }

  if (!isStandardSchemaLike(schema)) {
    const reason = `"${instruction.component}" is registered with a raw JSON Schema, which this validation gate doesn't check yet`
    pushDebugLogs([`[tambo] ${reason}`])
    return { ok: false, reason }
  }

  const result = schema['~standard'].validate(instruction.data)
  if (result instanceof Promise) {
    const reason = `"${instruction.component}"'s schema validates asynchronously, which isn't supported here`
    pushDebugLogs([`[tambo] ${reason}`])
    return { ok: false, reason }
  }

  if (result.issues) {
    const reason = `data for "${instruction.component}" doesn't match its schema: ${result.issues.map((issue) => issue.message).join('; ')}`
    pushDebugLogs([`[tambo] ${reason}`])
    return { ok: false, reason }
  }

  return {
    ok: true,
    content: {
      id: instruction.id,
      type: 'component',
      name: registered.name,
      props: result.value,
      streamingState: 'done',
    },
  }
}
