import { defineManifest } from '@crxjs/vite-plugin'
import { loadEnv } from 'vite'

import pkg from './package.json'

function clerkFrontendApiFromPublishableKey(publishableKey: string | undefined): string {
  if (!publishableKey) throw new Error('VITE_CLERK_PUBLISHABLE_KEY is missing from .env')
  const encodedHost = publishableKey.replace(/^pk_(test|live)_/, '')
  const host = Buffer.from(encodedHost, 'base64').toString('utf-8').replace(/\$$/, '')
  return `https://${host}`
}

const DEV_EXTENSION_PUBLIC_KEY =
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAtqGdn3IBXIBpB3dPAESv9e7WCzxxhMlXjnLURMj5TYHHCxMw6KKbvW5L+3Bjckd9WQhtIfhpBERUwiozYHgk1sssP4f6Hx7BHI/o1DqkoRXjEK2WbkqdQRNKTfl7ne1BiDLiKF59mmG8a/b1TdoovzQ2TGcnYQ0LOnwXL4osPmKJ61pg8UFZ2lyh5ed7iXSUMHSZls3L4vAiYVKPr4L4mJeo2oNzpoQ9w9/ds7FouornIkXkhKOTm7uEmPqHsXbU/lTd95zZX0AhbVGWysGEHYRe2AVO8US3Bwhqc8p7+zF6FQGvOvtg0fEsRUm9gXLWhnWYvi0k8xwcUkXFQ1hRoQIDAQAB'

export default defineManifest(({ mode }) => {
  const env = loadEnv(mode, process.cwd())
  for (const required of ['VITE_BUI_BACKEND_URL', 'VITE_CLERK_SYNC_HOST']) {
    if (!env[required]) throw new Error(`${required} is missing from .env`)
  }
  const CLERK_SYNC_HOST = env.VITE_CLERK_SYNC_HOST
  const CLERK_FRONTEND_API = clerkFrontendApiFromPublishableKey(env.VITE_CLERK_PUBLISHABLE_KEY)
  const IS_DEVELOPMENT = env.VITE_ENVIRONMENT === 'development'
  return {
    ...(IS_DEVELOPMENT ? { key: DEV_EXTENSION_PUBLIC_KEY } : {}),
    manifest_version: 3,
    name: 'Bui',
    description:
      "Talk to Bui about the website you're on. It answers out loud, draws to explain, teaches step by step and researches for you.",
    minimum_chrome_version: '116',
    version: pkg.version,
    icons: {
      16: 'icons/icon-16.png',
      32: 'icons/icon-32.png',
      48: 'icons/icon-48.png',
      128: 'icons/icon-128.png',
    },
    action: {
      default_title: 'Bui',
      default_icon: {
        16: 'icons/icon-16.png',
        32: 'icons/icon-32.png',
        48: 'icons/icon-48.png',
        128: 'icons/icon-128.png',
      },
    },
    options_page: 'src/options/index.html',
    background: {
      service_worker: 'src/background/index.ts',
      type: 'module',
    },
    content_scripts: [
      {
        matches: ['<all_urls>'],
        js: ['src/content/index.tsx'],
        run_at: 'document_idle',
      },
      {
        matches: ['<all_urls>'],
        js: ['src/content/permissionWatch.ts', 'src/content/networkWatch.ts'],
        run_at: 'document_start',
        world: 'MAIN',
      },
      {
        matches: ['<all_urls>'],
        js: ['src/content/frameRelay.ts'],
        run_at: 'document_start',
        all_frames: true,
        match_about_blank: true,
      },
    ],
    permissions: [
      'storage',
      'unlimitedStorage',
      'tabs',
      'cookies',
      'declarativeNetRequestWithHostAccess',
      'offscreen',
      ...(IS_DEVELOPMENT ? ['pageCapture', 'downloads', 'debugger'] : []),
    ],
    host_permissions: [
      ...new Set(['<all_urls>', `${CLERK_SYNC_HOST}/*`, `${CLERK_FRONTEND_API}/*`]),
    ],
    web_accessible_resources: [
      {
        resources: ['content.css', 'fonts/*', 'icons/icon-128.png'],
        matches: ['<all_urls>'],
        use_dynamic_url: true,
      },
    ],
  }
})
