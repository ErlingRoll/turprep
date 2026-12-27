import {
  FollowSettingsSchema,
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
  return {
    settings: () => request(),
    generate: () => request("/passwords", "POST"),
    addPassword: (password: string) => request("/passwords", "POST", { password }),
    revoke: (id: string) => request("/passwords/" + id, "DELETE"),
    visibility: (date: string, value: FollowVisibility) => request("/days/" + date, "PUT", value),
    datedAlbum: (date: string, file: File) =>
      request("/days/" + date + "/album?dated=1", "PUT", file),
    album: (date: string, file?: File) =>
      request("/days/" + date + "/album", file ? "PUT" : "DELETE", file),
  }
}

export function followClient(tripId: string, credential: string | { token: string }) {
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
    media: async (id: string, signal: AbortSignal) =>
      (await request("/media/" + id, undefined, signal)).blob(),
    comment: async (id: string, body: PhotoCommentInput) =>
      PhotoCommentSchema.parse(await (await request("/media/" + id + "/comments", body)).json()),
  }
}
export type FollowClient = ReturnType<typeof followClient>
