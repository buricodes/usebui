export type MicPermission = 'granted' | 'prompt' | 'denied' | 'unknown'

export const MIC_GRANT_PAGE = 'src/options/index.html#microphone'

export async function micPermission(): Promise<MicPermission> {
  try {
    const status = await navigator.permissions.query({ name: 'microphone' as PermissionName })
    return status.state
  } catch {
    return 'unknown'
  }
}

export function micSettingsUrl(): string {
  const origin = `chrome-extension://${chrome.runtime.id}`
  return `chrome://settings/content/siteDetails?site=${encodeURIComponent(origin)}`
}
