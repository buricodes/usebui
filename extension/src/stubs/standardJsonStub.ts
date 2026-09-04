import { toJSONSchema } from 'zod/v4/core'

export function loadVendor(): void {}

function convert(schema: unknown): unknown {
  return toJSONSchema(schema as Parameters<typeof toJSONSchema>[0])
}

type ToJsonSchemaStub = typeof convert & { sync: typeof convert; async: typeof convert }

export const toJsonSchema = Object.assign(convert, {
  sync: convert,
  async: convert,
}) as ToJsonSchemaStub
