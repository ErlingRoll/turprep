import type { Book } from "@turprep/models"
import { createAnonymousSupabaseClient, createUserSupabaseClient } from "./supabase.js"

export async function saveBook(token: string, tripId: string, layout: Book | null) {
  const db = createUserSupabaseClient(token)
  const books = db.from("trip_fotofiks_books")
  if (!layout) {
    const { error } = await books.delete().eq("trip_id", tripId)
    if (error) throw error
    return
  }

  // Check every page against this trip before replacing a working book.
  const needed = new Set(layout.items.map((item) => item.id))
  const found = new Set<string>()
  for (let start = 0; ; start += 200) {
    const { data, error } = await db
      .from("trip_follow_media")
      .select("fotofiks_id")
      .eq("trip_id", tripId)
      .order("id")
      .range(start, start + 199)
    if (error) throw error
    for (const { fotofiks_id: id } of data) {
      if (!needed.has(id)) continue
      if (found.has(id)) return false
      found.add(id)
    }
    if (data.length < 200) break
  }
  if (found.size !== needed.size) return false
  const { error } = await books.upsert({ trip_id: tripId, layout })
  if (error) throw error
  return true
}

async function loadBook(tripId: string, token: string) {
  const { data, error } = await createAnonymousSupabaseClient().rpc("read_fotofiks_book", {
    target_trip: tripId,
    remembered_token: token,
  })
  if (error?.code === "PGRST202") return null
  if (error) throw error
  return data
}
async function preference(token: string, tripId: string, bookFirst?: boolean) {
  const table = createUserSupabaseClient(token).from("trip_fotofiks_books")
  const query = bookFirst === undefined ? table : table.update({ open_first: bookFirst })
  const { data, error } = await query.select("open_first").eq("trip_id", tripId).maybeSingle()
  if (error) throw error
  return data ? { bookFirst: data.open_first as boolean } : null
}

async function available(token: string, tripId: string) {
  const { error } = await createUserSupabaseClient(token)
    .from("trip_fotofiks_books")
    .select("trip_id")
    .eq("trip_id", tripId)
    .limit(1)
  return !error
}
export const books = { saveBook, loadBook, available, preference }
