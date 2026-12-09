import '@testing-library/jest-dom/vitest'

import { cleanup, configure } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

import { resetErrorReporting } from '@/platform/errors/reporting'

import { closeAllBroadcastChannels, FakeBroadcastChannel } from './broadcastChannel'

// jsdom has no ResizeObserver; Headless UI uses it to track menu anchors. Every supported browser has it.
class NoopResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= NoopResizeObserver

globalThis.BroadcastChannel = FakeBroadcastChannel as unknown as typeof BroadcastChannel

// jsdom has no Web Animations API. Headless UI waits for CSS transitions through it (menus and
// dialogs animate in and out); with none running, transitions finish on the next frames.
Element.prototype.getAnimations ??= () => []

// Most pages are lazy route chunks: the first import of one in a busy parallel run can take longer
// than the 1 s default of findBy/waitFor. Waiting longer changes no assertion.
configure({ asyncUtilTimeout: 4000 })

afterEach(() => {
  cleanup()
  closeAllBroadcastChannels()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  window.history.pushState({}, '', '/')
  window.localStorage.clear()
  document.documentElement.className = ''
  document.documentElement.removeAttribute('style')
  document.documentElement.removeAttribute('data-density')
  resetErrorReporting()
})
