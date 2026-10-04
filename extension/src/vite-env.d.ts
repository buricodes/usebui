/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ENVIRONMENT: 'development' | 'production'
  readonly VITE_BUI_BACKEND_URL: string
  readonly VITE_CLERK_PUBLISHABLE_KEY: string
  readonly VITE_CLERK_SYNC_HOST: string
  readonly VITE_TAMBO_API_KEY: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
