// GitHub refuses to be framed, so signing in and choosing repos happen in a popup window that loads this same app,
// goes to GitHub and, back here, reports to the window behind and closes.

/** `login`: sign in (and install the App if needed) · `install`: install the App · `manage`: change which repos it reads */
export type PopupMode = 'login' | 'install' | 'manage'

/** What the popup tells the app behind it. */
export type PopupMessage =
  /** Signed in, and done. */
  | { type: 'signed-in' }
  /** Signed in, but the App is installed nowhere: the popup goes on to GitHub to install it. */
  | { type: 'installing' }
  /** Back from installing the App or changing its repos. */
  | { type: 'installed' }
  | { type: 'error'; message: string }

/** In the popup's own sessionStorage, so it is still there after the trip to GitHub. */
export const POPUP_KEY = 'doc-atlas:gh-popup'
export const POPUP_CHANNEL = 'doc-atlas:gh-popup'
const PARAM = 'gh-popup'
const MODES: readonly string[] = ['login', 'install', 'manage'] satisfies PopupMode[]

/**
 * At startup: is this window the GitHub popup? `start` is what it was opened for, or null when it is back from GitHub.
 * GitHub's own parameters stay in the URL for takeOAuthReturn.
 */
export function takePopup(
  loc: { search: string; pathname: string },
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  replace: (url: string) => void,
): { start: PopupMode | null } | null {
  const mode = new URLSearchParams(loc.search).get(PARAM)
  if (mode !== null && MODES.includes(mode)) {
    storage.setItem(POPUP_KEY, '1')
    replace(loc.pathname)
    return { start: mode as PopupMode }
  }
  return storage.getItem(POPUP_KEY) === null ? null : { start: null }
}

export const popupUrl = (mode: PopupMode, loc: { origin: string; pathname: string }): string =>
  `${loc.origin}${loc.pathname}?${PARAM}=${mode}`

const WIDTH = 640
const HEIGHT = 760

/** Centered over the app, never starting above or left of it. */
export function popupFeatures(w: { screenX: number; screenY: number; outerWidth: number; outerHeight: number }): string {
  const left = Math.round(w.screenX + Math.max(0, (w.outerWidth - WIDTH) / 2))
  const top = Math.round(w.screenY + Math.max(0, (w.outerHeight - HEIGHT) / 2))
  return `popup,width=${WIDTH},height=${HEIGHT},left=${left},top=${top}`
}

/** Call it straight from the click, or the browser blocks it. Null when blocked. */
export const openPopup = (mode: PopupMode): Window | null =>
  window.open(popupUrl(mode, location), 'doc-atlas-github', popupFeatures(window))

/** From the popup: report how it went, if there is something to say, and close. */
export function finishPopup(message: PopupMessage | null) {
  if (message) postToApp(message)
  sessionStorage.removeItem(POPUP_KEY)
  window.close()
}

/** A channel and not `window.opener`, which a page in between can cut off. */
export function postToApp(message: PopupMessage) {
  const channel = new BroadcastChannel(POPUP_CHANNEL)
  channel.postMessage(message)
  channel.close()
}
