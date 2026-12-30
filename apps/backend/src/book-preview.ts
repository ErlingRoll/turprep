import type { FollowRepository } from "./follow-repository.js"

const capacity = 32 * 1024 * 1024
type Preview = { bytes: Buffer; type: string }

// Storage object names change on every replacement. Call only after the
// follower RPC has authorized this request and returned the current path.
export function bookPreviews(repository: FollowRepository) {
  const cache = new Map<string, Preview>()
  const pending = new Map<
    string,
    {
      result: Promise<Preview | null>
      controller: AbortController
      readers: number
    }
  >()
  let bytes = 0
  let active = 0
  const waiting: (() => void)[] = []

  async function generate(path: string, signal: AbortSignal): Promise<Preview | null> {
    // Limit both original downloads and native decodes, including during fast scrolls.
    if (active >= 2) await new Promise<void>((resolve) => waiting.push(resolve))
    else active++
    try {
      if (signal.aborted) return null
      const file = await repository.download(
        path,
        AbortSignal.any([signal, AbortSignal.timeout(30000)]),
      )
      if (signal.aborted) return null
      const source = Buffer.from(await file.arrayBuffer())
      const png = path.endsWith(".png")
      let preview: Preview
      try {
        const { default: sharp } = await import("sharp")
        const image = sharp(source, { limitInputPixels: 64000000 })
          .autoOrient()
          .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
        preview = png
          ? { bytes: await image.webp({ quality: 86 }).toBuffer(), type: "image/webp" }
          : { bytes: await image.jpeg({ quality: 85 }).toBuffer(), type: "image/jpeg" }
      } catch {
        // A browser may support an original outside our decoder's limits.
        return { bytes: source, type: png ? "image/png" : "image/jpeg" }
      }
      if (signal.aborted) return null
      cache.set(path, preview)
      bytes += preview.bytes.length
      while (bytes > capacity || cache.size > 512) {
        const [key, oldest] = cache.entries().next().value!
        bytes -= oldest.bytes.length
        cache.delete(key)
      }
      return preview
    } catch (error) {
      if (signal.aborted) return null
      throw error
    } finally {
      const next = waiting.shift()
      if (next) next()
      else active--
    }
  }

  return async (path: string, signal: AbortSignal) => {
    const hit = cache.get(path)
    if (hit) {
      cache.delete(path)
      cache.set(path, hit)
      return hit
    }
    let job = pending.get(path)
    if (!job) {
      if (waiting.length >= 12) return null
      const controller = new AbortController()
      const result = generate(path, controller.signal).finally(() => {
        if (pending.get(path)?.controller === controller) pending.delete(path)
      })
      job = { result, controller, readers: 0 }
      pending.set(path, job)
    }
    // Cover and spread can share a download. Only cancel when both leave.
    const shared = job
    shared.readers++
    const leave = () => {
      if (--shared.readers === 0) {
        if (pending.get(path) === shared) pending.delete(path)
        shared.controller.abort()
      }
    }
    signal.addEventListener("abort", leave, { once: true })
    try {
      return await shared.result
    } finally {
      signal.removeEventListener("abort", leave)
    }
  }
}
