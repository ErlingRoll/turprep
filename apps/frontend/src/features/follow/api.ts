import { mediaQueue } from "./media-queue"
import {
  FollowSettingsSchema,
  StoredCaptionSchema,
  type CaptionChange,
  albumPartBytes,
  AlbumUploadSchema,
  type AlbumUpload,
  FollowResponseSchema,
  PhotoCommentSchema,
  type PhotoCommentInput,
  type FollowVisibility,
} from "@turprep/models"

const base = import.meta.env.VITE_API_BASE_URL ?? ""
export class FollowError extends Error {
  readonly status: number
  constructor(status: number) {
    super("Follow request failed")
    this.status = status
  }
}

export function manageFollow(tripId: string, token: string) {
  async function request(
    path = "",
    method = "GET",
    body?: File | FollowVisibility | { password: string },
  ) {
    const file = body instanceof File
    const response = await fetch(base + "/api/trips/" + tripId + "/follow" + path, {
      method,
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": file ? "application/zip" : "application/json",
      },
      body: file ? body : JSON.stringify(body),
    })
    if (!response.ok) throw new FollowError(response.status)
    return FollowSettingsSchema.parse(await response.json())
  }
  const sessions = new WeakMap<File, { path: string; received: number }>()
  async function transfer(path: string, part?: Blob): Promise<AlbumUpload> {
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await fetch(base + "/api/trips/" + tripId + "/follow" + path, {
          method: part ? "PUT" : "GET",
          headers: {
            Authorization: "Bearer " + token,
            ...(part ? { "Content-Type": "application/zip" } : {}),
          },
          body: part,
          cache: "no-store",
          signal: AbortSignal.timeout(90000),
        })
        if (!response.ok) throw new FollowError(response.status)
        return AlbumUploadSchema.parse(await response.json())
      } catch (e) {
        if (attempt >= 2 || (e instanceof FollowError && e.status < 500 && e.status !== 429))
          throw e
        await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt))
      }
    }
  }

  async function datedAlbum(date: string, file: File, progress: (received: number) => void) {
    if (file.size <= albumPartBytes) return request("/days/" + date + "/album?dated=1", "PUT", file)
    const session = sessions.get(file) ?? {
      path: "/days/" + date + "/uploads/" + crypto.randomUUID(),
      received: 0,
    }
    sessions.set(file, session)
    try {
      let state: AlbumUpload | undefined
      while (session.received < file.size) {
        const end = Math.min(file.size, session.received + albumPartBytes)
        progress(session.received)
        state = await transfer(
          session.path + "/" + session.received + "?size=" + file.size,
          file.slice(session.received, end),
        )
        if (state.received !== end) throw new Error("Unexpected upload offset")
        session.received = end
      }
      progress(session.received)
      while (!state || state.state === "processing") {
        await new Promise((resolve) => setTimeout(resolve, 1800))
        state = await transfer(session.path)
      }
      if (state.state !== "complete") {
        sessions.delete(file)
        throw new FollowError(state.state === "conflict" ? 409 : 400)
      }
      const result = await request()
      sessions.delete(file)
      return result
    } catch (e) {
      if (e instanceof FollowError && [404, 409].includes(e.status)) sessions.delete(file)
      throw e
    }
  }
  return {
    settings: () => request(),
    generate: () => request("/passwords", "POST"),
    addPassword: (password: string) => request("/passwords", "POST", { password }),
    revoke: (id: string) => request("/passwords/" + id, "DELETE"),
    visibility: (date: string, value: FollowVisibility) => request("/days/" + date, "PUT", value),
    datedAlbum,
    album: (date: string, file?: File) =>
      request("/days/" + date + "/album", file ? "PUT" : "DELETE", file),
  }
}

export function followClient(tripId: string, credential: string | { token: string }) {
  const enqueue = mediaQueue()
  async function request(path: string, body?: PhotoCommentInput, signal?: AbortSignal) {
    const response = await fetch(base + "/api/follow/" + encodeURIComponent(tripId) + path, {
      method: body ? "POST" : "GET",
      headers: {
        ...(typeof credential === "string"
          ? { "X-Trip-Password": encodeURIComponent(credential) }
          : { "X-Trip-Token": credential.token }),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal,
      cache: "no-store",
    })
    if (!response.ok) throw new FollowError(response.status)
    return response
  }
  return {
    token: typeof credential === "string" ? undefined : credential.token,
    feed: async (signal?: AbortSignal) =>
      FollowResponseSchema.parse(await (await request("", undefined, signal)).json()),
    media: async (id: string, signal: AbortSignal, preview = false, priority?: () => number) =>
      enqueue(
        signal,
        async (active) => {
          const path = "/media/" + id + (preview ? "?preview=book" : "")
          return (await request(path, undefined, active)).blob()
        },
        priority,
        preview ? 35000 : 90000,
      ),
    comment: async (id: string, body: PhotoCommentInput) =>
      PhotoCommentSchema.parse(await (await request("/media/" + id + "/comments", body)).json()),
  }
}
export type FollowClient = ReturnType<typeof followClient>

export async function tripCaptions(tripId: string, token: string, signal: AbortSignal) {
  const response = await fetch(
    base + "/api/trips/" + encodeURIComponent(tripId) + "/follow/captions",
    {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      signal,
    },
  )
  if (!response.ok) throw new FollowError(response.status)
  return StoredCaptionSchema.array().parse(await response.json())
}

export async function saveCaption(
  tripId: string,
  token: string,
  change: CaptionChange,
  signal: AbortSignal,
) {
  const response = await fetch(
    base + "/api/trips/" + encodeURIComponent(tripId) + "/follow/captions",
    {
      method: "PATCH",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
      body: JSON.stringify(change),
    },
  )
  if (response.status !== 204) throw new FollowError(response.status)
}
