export function pushDebugLogs(lines: string[]) {
  for (const line of lines) console.debug(`[bui] ${line}`)
}
