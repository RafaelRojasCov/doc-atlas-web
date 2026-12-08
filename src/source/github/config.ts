export const GITHUB_CLIENT_ID: string = import.meta.env.VITE_GITHUB_CLIENT_ID ?? ''
export const GITHUB_AUTH_URL: string = (import.meta.env.VITE_GITHUB_AUTH_URL ?? '').replace(/\/+$/, '')
export const githubEnabled: boolean = GITHUB_CLIENT_ID !== '' && GITHUB_AUTH_URL !== ''
export const GITHUB_API = 'https://api.github.com'
