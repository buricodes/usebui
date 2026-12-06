export const IS_DEVELOPMENT = import.meta.env.VITE_ENVIRONMENT === 'development'

export const BUI_BACKEND_URL = import.meta.env.VITE_BUI_BACKEND_URL

export const CLERK_PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY

export const CLERK_SYNC_HOST = import.meta.env.VITE_CLERK_SYNC_HOST

export const POSTHOG_KEY = import.meta.env.VITE_POSTHOG_KEY ?? ''

export const POSTHOG_HOST = import.meta.env.VITE_POSTHOG_HOST ?? 'https://eu.i.posthog.com'
