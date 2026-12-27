// Limit concurrent full-quality downloads even when gradual loading is disabled.
// Each follower session owns its queue. An unmounted photo gives up its place.
export function mediaQueue() {
  let available = 4
  const waiting = new Set<() => void>()

  async function acquire(signal: AbortSignal) {
    signal.throwIfAborted()
    if (available) {
      available--
      return
    }
    await new Promise<void>((resolve, reject) => {
      function cancel() {
        waiting.delete(start)
        reject(signal.reason)
      }
      function start() {
        waiting.delete(start)
        signal.removeEventListener("abort", cancel)
        resolve()
      }
      waiting.add(start)
      signal.addEventListener("abort", cancel, { once: true })
    })
  }

  return async (signal: AbortSignal, download: (signal: AbortSignal) => Promise<Blob>) => {
    await acquire(signal)
    try {
      signal.throwIfAborted()
      // Include the body transfer in the timeout, but not time spent in the queue.
      return await download(AbortSignal.any([signal, AbortSignal.timeout(90000)]))
    } finally {
      const next = waiting.values().next().value
      if (next) next()
      else available++
    }
  }
}
