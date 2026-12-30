import { randomUUID } from "node:crypto"
import { z } from "zod"
import {
  FollowSettingsSchema,
  StoredCaptionSchema,
  type CaptionChange,
  type StoredCaption,
  type FollowVisibility,
  type PhotoCommentInput,
} from "@turprep/models"
import { createAnonymousSupabaseClient, createUserSupabaseClient } from "./supabase.js"
import { matchAlbum, safeDayUpdate } from "./album-matching.js"
import type { readFotofixAlbum } from "./fotofix.js"

type Album = Awaited<ReturnType<typeof readFotofixAlbum>>
const bucket = "trip-albums"

export function createFollowRepository() {
  return {
    async owner(token: string, tripId: string, date?: string) {
      const db = createUserSupabaseClient(token)
      const { data, error } = await db.rpc("is_trip_owner", { target_trip_id: tripId })
      if (error) throw error
      if (data !== true || !date) return data === true
      const range = await db
        .from("trips")
        .select("id")
        .eq("id", tripId)
        .lte("start_date", date)
        .gte("end_date", date)
        .maybeSingle()
      if (range.error) throw range.error
      return !!range.data
    },
    async settings(token: string, tripId: string) {
      const db = createUserSupabaseClient(token)
      const [passwords, days] = await Promise.all([
        db
          .from("trip_follow_passwords")
          .select("id,password")
          .eq("trip_id", tripId)
          .order("created_at"),
        db
          .from("trip_follow_days")
          .select(
            "date:trip_date,published,albumPublished:album_published,albumTitle:album_title,media:trip_follow_media(count)",
          )
          .eq("trip_id", tripId),
      ])
      if (passwords.error || days.error) throw passwords.error ?? days.error
      return FollowSettingsSchema.parse({
        passwords: passwords.data,
        days: days.data.map((day) => ({ ...day, count: day.media[0].count })),
      })
    },
    async addPassword(token: string, tripId: string, password?: string) {
      const { error } = await createUserSupabaseClient(token)
        .from("trip_follow_passwords")
        .insert({ trip_id: tripId, password })
      if (error?.code === "23505") return false
      if (error) throw error
      return true
    },
    async removePassword(token: string, tripId: string, id: string) {
      const { error } = await createUserSupabaseClient(token)
        .from("trip_follow_passwords")
        .delete()
        .eq("trip_id", tripId)
        .eq("id", id)
      if (error) throw error
    },
    async visibility(token: string, tripId: string, date: string, value: FollowVisibility) {
      const table = createUserSupabaseClient(token).from("trip_follow_days")
      const flags = { published: value.published, album_published: value.albumPublished }
      const { error } = value.albumPublished
        ? await table
            .update(flags)
            .eq("trip_id", tripId)
            .eq("trip_date", date)
            .not("album_title", "is", null)
            .select("trip_id")
            .single()
        : await table.upsert({ trip_id: tripId, trip_date: date, ...flags })
      if (error) throw error
    },
    async captions(token: string, tripId: string) {
      const db = createUserSupabaseClient(token)
      const rows: StoredCaption[] = []
      for (;;) {
        const { data, error } = await db
          .from("trip_follow_media")
          .select("id,date:trip_date,position,fotofiksId:fotofiks_id,title,caption")
          .eq("trip_id", tripId)
          .not("fotofiks_id", "is", null)
          .order("trip_date")
          .order("position")
          .range(rows.length, rows.length + 199)
        if (error) throw error
        rows.push(...StoredCaptionSchema.array().parse(data))
        if (data.length < 200) return rows
      }
    },
    async updateCaption(token: string, tripId: string, { before, after }: CaptionChange) {
      const db = createUserSupabaseClient(token)
      // Require the same source ID, row, day, position and text the owner reviewed.
      const { data, error } = await db
        .from("trip_follow_media")
        .update({ title: after.title, caption: after.caption })
        .eq("trip_id", tripId)
        .eq("id", before.id)
        .eq("fotofiks_id", before.fotofiksId)
        .eq("trip_date", before.date)
        .eq("position", before.position)
        .eq("title", before.title)
        .eq("caption", before.caption)
        .select("id")
        .maybeSingle()
      if (error) throw error
      return data?.id === before.id
    },
    async album(token: string, tripId: string, date: string, album: Album | null) {
      const db = createUserSupabaseClient(token)
      const storage = db.storage.from(bucket)
      const current = await db
        .from("trip_follow_media")
        .select("object_name,content_hash,fotofiks_id")
        .eq("trip_id", tripId)
        .eq("trip_date", date)
        .order("position")
      if (current.error) throw current.error
      const incoming = album?.items ?? []
      const matches = album
        ? await matchAlbum(current.data, incoming, async (name) => {
            const result = await storage.download(name)
            if (result.error) throw result.error
            return new Uint8Array(await result.data.arrayBuffer())
          })
        : []
      if (album?.day) {
        // Never silently discard prior photos or move their comments between days.
        const ids = incoming.flatMap((item) => (item.fotofiksId ? [item.fotofiksId] : []))
        if (!safeDayUpdate(current.data, matches)) return "conflict"
        const elsewhere = await db
          .from("trip_follow_media")
          .select("fotofiks_id")
          .eq("trip_id", tripId)
          .neq("trip_date", date)
          .in("fotofiks_id", ids)
          .limit(1)
        if (elsewhere.error) throw elsewhere.error
        if (elsewhere.data.length) return "conflict"
      }
      const items = []
      async function cleanup(paths: string[]) {
        if (!paths.length) return
        try {
          const { error } = await storage.remove(paths)
          if (error) throw error
        } catch {
          console.error("Could not remove unused trip album files", tripId, date)
        }
      }
      const uploaded: string[] = []
      try {
        for (const [index, item] of incoming.entries()) {
          const objectName = tripId + "/" + randomUUID() + "." + item.extension
          const { error } = await storage.upload(objectName, await item.load(), {
            contentType: item.contentType,
            cacheControl: "0",
          })
          if (error) throw error
          uploaded.push(objectName)
          items.push({
            ...matches[index],
            objectName,
            title: item.title,
            caption: item.caption,
            cover: item.cover,
          })
        }
      } catch (error) {
        await cleanup(uploaded)
        throw error
      }
      const { data, error, status } = await db.rpc("replace_trip_album", {
        target_trip: tripId,
        target_date: date,
        expected_files: current.data.map((row) => row.object_name),
        album_name: album?.title ?? null,
        items,
      })
      if (error) {
        // A lost response does not prove the transaction rolled back.
        if (status >= 400 && status < 500) await cleanup(uploaded)
        throw error
      }
      await cleanup(z.array(z.string().startsWith(tripId + "/")).parse(data))
    },
    async read(
      tripId: string,
      credential: string | { token: string },
      mediaId?: string,
      comment?: PhotoCommentInput,
    ): Promise<unknown> {
      const { data, error } = await createAnonymousSupabaseClient().rpc("follow_trip", {
        target_trip: tripId,
        pass: typeof credential === "string" ? credential : null,
        remembered_token: typeof credential === "string" ? undefined : credential.token,
        media: mediaId,
        commenter: comment?.username,
        body: comment?.message,
      })
      if (error) throw error
      return data
    },
    async download(key: string, signal?: AbortSignal) {
      const { data, error } = await createAnonymousSupabaseClient()
        .storage.from(bucket)
        .download(key, {}, { signal })
      if (error) throw error
      return data
    },
  }
}
export type FollowRepository = ReturnType<typeof createFollowRepository>
