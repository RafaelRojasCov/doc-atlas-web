import { describe, expect, it, vi } from 'vitest'
import { popupFeatures, popupUrl, POPUP_KEY, takePopup } from './popup'

function fakeStorage(marked = false) {
  const data = new Map<string, string>(marked ? [[POPUP_KEY, '1']] : [])
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    has: (k: string) => data.has(k),
  }
}

const loc = (search: string) => ({ search, pathname: '/app/' })

describe('takePopup', () => {
  it('no es la ventana de GitHub sin parámetro ni marca', () => {
    const replace = vi.fn()
    const storage = fakeStorage()
    expect(takePopup(loc('?code=c1&state=abc'), storage, replace)).toBeNull()
    expect(storage.has(POPUP_KEY)).toBe(false)
    expect(replace).not.toHaveBeenCalled()
  })

  it.each(['login', 'install', 'manage'] as const)('gh-popup=%s marca la ventana y limpia la URL', (mode) => {
    const replace = vi.fn()
    const storage = fakeStorage()
    expect(takePopup(loc(`?gh-popup=${mode}`), storage, replace)).toEqual({ start: mode })
    expect(storage.has(POPUP_KEY)).toBe(true)
    expect(replace).toHaveBeenCalledWith('/app/')
  })

  it('ignora un valor desconocido', () => {
    const storage = fakeStorage()
    expect(takePopup(loc('?gh-popup=otro'), storage, vi.fn())).toBeNull()
    expect(storage.has(POPUP_KEY)).toBe(false)
  })

  it('al volver de GitHub reconoce la marca y deja el ?code para takeOAuthReturn', () => {
    const replace = vi.fn()
    expect(takePopup(loc('?code=c1&state=abc'), fakeStorage(true), replace)).toEqual({ start: null })
    expect(replace).not.toHaveBeenCalled()
  })
})

describe('popupUrl', () => {
  it('abre la propia app, sin hash ni otros parámetros', () => {
    expect(popupUrl('login', { origin: 'https://x.dev', pathname: '/app/' })).toBe('https://x.dev/app/?gh-popup=login')
  })
})

describe('popupFeatures', () => {
  it('centra la ventana sobre la app', () => {
    expect(popupFeatures({ screenX: 100, screenY: 50, outerWidth: 1400, outerHeight: 900 })).toBe(
      'popup,width=640,height=760,left=480,top=120',
    )
  })

  it('no pone la ventana por encima de una app más pequeña', () => {
    expect(popupFeatures({ screenX: 100, screenY: 50, outerWidth: 400, outerHeight: 500 })).toBe(
      'popup,width=640,height=760,left=100,top=50',
    )
  })
})
