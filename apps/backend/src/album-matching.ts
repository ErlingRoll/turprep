import { createHash } from "node:crypto"

type StoredMedia = { object_name: string; content_hash: string | null; fotofiks_id?: string | null }

export function fingerprint(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex")
}

export async function matchAlbum(
  existing: StoredMedia[],
  incoming: (({ bytes: Uint8Array } | { contentHash: string }) & { fotofiksId?: string | null })[],
  download: (name: string) => Promise<Uint8Array>,
) {
  // Reserve ID matches before legacy files can claim identical copies.
  const remaining = new Set(existing)
  const matches = incoming.map((item) => {
    const fotofiksId = item.fotofiksId ?? null
    const match = fotofiksId ? existing.find((item) => item.fotofiks_id === fotofiksId) : undefined
    if (match) remaining.delete(match)
    return {
      contentHash: "contentHash" in item ? item.contentHash : fingerprint(item.bytes),
      fotofiksId,
      previousName: match?.object_name ?? null,
    }
  })

  // Only fall back to bytes when at least one side predates stable IDs.
  for (const item of remaining) {
    const hash = item.content_hash ?? fingerprint(await download(item.object_name))
    const match = matches.find(
      (candidate) =>
        !candidate.previousName &&
        candidate.contentHash === hash &&
        !(item.fotofiks_id && candidate.fotofiksId),
    )
    if (match) {
      match.previousName = item.object_name
      match.fotofiksId ??= item.fotofiks_id ?? null
    }
  }
  return matches
}

export function safeDayUpdate(
  existing: StoredMedia[],
  incoming: { previousName: string | null }[],
) {
  const matched = new Set(incoming.map((item) => item.previousName))
  return existing.every((item) => matched.has(item.object_name))
}
