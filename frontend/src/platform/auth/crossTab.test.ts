import { afterEach, describe, expect, it, vi } from 'vitest'

import { otherTab } from '@/test/broadcastChannel'

import { type CrossTabMessage, crossTabName, openCrossTab, parseCrossTabMessage } from './crossTab'

const session = { idleExpiresAt: '2026-12-09T17:00:00Z', expiresAt: '2026-12-16T09:00:00Z' }

describe('parseCrossTabMessage', () => {
  it.each<CrossTabMessage>([
    { type: 'signed-out' },
    { type: 'signed-in', userId: 4 },
    { type: 'refreshed', userId: 4, session },
  ])('accepts %j', (message) => {
    expect(parseCrossTabMessage(message)).toEqual(message)
  })

  it('keeps only the known fields', () => {
    expect(parseCrossTabMessage({ type: 'signed-in', userId: 4, token: 'secret' })).toEqual({ type: 'signed-in', userId: 4 })
  })

  it.each([null, 'signed-out', { type: 'signed-in' }, { type: 'signed-in', userId: '4' }, { type: 'refreshed', userId: 4 }, { type: 'other', userId: 4 }])(
    'ignores %j',
    (value) => {
      expect(parseCrossTabMessage(value)).toBeNull()
    },
  )
})

describe('openCrossTab', () => {
  it('names the channel after the app, so apps on one origin do not hear each other', () => {
    expect(crossTabName('crm')).toBe('crm:auth')
  })

  it('talks to the other tabs over BroadcastChannel, never to itself', async () => {
    const tab = otherTab('crm')
    const channel = openCrossTab('crm')
    const heard = vi.fn()
    channel.subscribe(heard)

    channel.post({ type: 'signed-in', userId: 4 })
    tab.post({ type: 'signed-out' })
    tab.post({ type: 'nonsense' })
    await vi.waitFor(() => expect(tab.received).toHaveLength(1))
    await vi.waitFor(() => expect(heard).toHaveBeenCalledOnce())

    expect(tab.received).toEqual([{ type: 'signed-in', userId: 4 }])
    expect(heard).toHaveBeenCalledWith({ type: 'signed-out' })
    channel.close()
  })

  describe('without BroadcastChannel', () => {
    afterEach(() => {
      vi.unstubAllGlobals()
      window.localStorage.clear()
    })

    it('falls back to storage events and leaves nothing in storage', () => {
      vi.stubGlobal('BroadcastChannel', undefined)
      const channel = openCrossTab('crm')
      const heard = vi.fn()
      const unsubscribe = channel.subscribe(heard)
      const setItem = vi.spyOn(Storage.prototype, 'setItem')

      channel.post({ type: 'refreshed', userId: 4, session })
      expect(setItem).toHaveBeenCalledWith('crm:auth', expect.stringContaining('"refreshed"'))
      expect(window.localStorage.getItem('crm:auth')).toBeNull()

      // Browsers fire `storage` only in the other tabs; simulate one of them writing.
      const write = (key: string, value: string) => window.dispatchEvent(new StorageEvent('storage', { key, newValue: value }))
      write('crm:auth', JSON.stringify({ message: { type: 'signed-in', userId: 4 }, nonce: '1' }))
      write('other:auth', JSON.stringify({ message: { type: 'signed-out' }, nonce: '2' }))
      write('crm:auth', 'not json')
      expect(heard).toHaveBeenCalledExactlyOnceWith({ type: 'signed-in', userId: 4 })

      unsubscribe()
      write('crm:auth', JSON.stringify({ message: { type: 'signed-out' }, nonce: '3' }))
      expect(heard).toHaveBeenCalledOnce()
      setItem.mockRestore()
    })
  })
})
