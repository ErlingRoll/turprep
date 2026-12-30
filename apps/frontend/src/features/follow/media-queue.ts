// Limit protected downloads, even when gradual loading is disabled.
// Re-evaluate priority at dispatch so a scroll can overtake older prefetches.
type Job = { start: () => void; priority: () => number }

export function mediaQueue() {
  let available = 4
  const waiting = new Set<Job>()

  async function acquire(signal: AbortSignal, priority: Job["priority"]) {
    signal.throwIfAborted()
    if (available) {
      available--
      return
    }
    await new Promise<void>((resolve, reject) => {
      const job = { start, priority }
      function cancel() {
        waiting.delete(job)
        reject(signal.reason)
      }
      function start() {
        waiting.delete(job)
        signal.removeEventListener("abort", cancel)
        resolve()
      }
      waiting.add(job)
      signal.addEventListener("abort", cancel, { once: true })
    })
  }

  return async (
    signal: AbortSignal,
    download: (signal: AbortSignal) => Promise<Blob>,
    priority = () => 0,
    timeout = 90000,
  ) => {
    await acquire(signal, priority)
    try {
      signal.throwIfAborted()
      // Include the body transfer in the timeout, but not time spent in the queue.
      return await download(AbortSignal.any([signal, AbortSignal.timeout(timeout)]))
    } finally {
      let next: Job | undefined
      let best = -1
      for (const job of waiting) {
        const score = job.priority()
        if (score > best) {
          next = job
          best = score
        }
      }
      if (next) next.start()
      else available++
    }
  }
}
