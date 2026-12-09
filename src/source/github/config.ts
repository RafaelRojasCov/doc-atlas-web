export const GITHUB_CLIENT_ID: string = import.meta.env.VITE_GITHUB_CLIENT_ID ?? ''
export const GITHUB_AUTH_URL: string = (import.meta.env.VITE_GITHUB_AUTH_URL ?? '').replace(/\/+$/, '')
export const githubEnabled: boolean = GITHUB_CLIENT_ID !== '' && GITHUB_AUTH_URL !== ''
export const GITHUB_API = 'https://api.github.com'
/** The App's public name in its github.com/apps/<slug> address; optional. */
export const GITHUB_APP_SLUG: string = (import.meta.env.VITE_GITHUB_APP_SLUG ?? '').trim()
/** Where to install the App and choose repos; null without the slug. */
export const INSTALL_URL: string | null = GITHUB_APP_SLUG
  ? `https://github.com/apps/${encodeURIComponent(GITHUB_APP_SLUG)}/installations/new`
  : null
/** Existing installations, to change which repos the App can read. */
export const INSTALLATIONS_URL = 'https://github.com/settings/installations'
