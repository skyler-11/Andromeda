/**
 * An in-memory BroadcastChannel for tests: messages reach every other open channel of the same
 * name (never the sender), asynchronously, as in a browser. Node's own BroadcastChannel would carry
 * messages between test files in the same worker, so setup.ts installs this one instead.
 */
const open = new Map<string, Set<FakeBroadcastChannel>>()

export class FakeBroadcastChannel extends EventTarget {
  readonly name: string
  onmessage: ((event: MessageEvent) => void) | null = null
  onmessageerror: ((event: MessageEvent) => void) | null = null
  private closed = false

  constructor(name: string) {
    super()
    this.name = name
    const peers = open.get(name) ?? new Set()
    peers.add(this)
    open.set(name, peers)
  }

  postMessage(message: unknown): void {
    if (this.closed) throw new DOMException('BroadcastChannel is closed', 'InvalidStateError')
    const data = structuredClone(message)
    for (const peer of open.get(this.name) ?? []) {
      if (peer === this) continue
      queueMicrotask(() => peer.deliver(data))
    }
  }

  close(): void {
    this.closed = true
    open.get(this.name)?.delete(this)
  }

  private deliver(data: unknown): void {
    if (this.closed) return
    const event = new MessageEvent('message', { data })
    this.onmessage?.(event)
    this.dispatchEvent(event)
  }
}

/** Close every channel, so no test hears another's tabs. */
export function closeAllBroadcastChannels(): void {
  for (const peers of open.values()) for (const channel of [...peers]) channel.close()
  open.clear()
}

/**
 * Another tab of the app named `appKey` (metaEnvelope's shortName is `test`): `post` sends it a
 * message as that tab would; `received` lists what this test's app told it.
 */
export function otherTab(appKey = 'test') {
  const channel = new FakeBroadcastChannel(`${appKey}:auth`)
  const received: unknown[] = []
  channel.addEventListener('message', (event) => received.push((event as MessageEvent).data))
  return { post: (message: unknown) => channel.postMessage(message), received, close: () => channel.close() }
}
