import assert from "node:assert/strict"
import { test } from "node:test"
import { matchAlbum } from "./album-matching.js"

const photo = (data: string) => ({ bytes: Buffer.from(data) })

test("legacy albums match by file contents after reordering and caption edits", async () => {
  const existing = ["a", "b", "c"].map((object_name) => ({ object_name, content_hash: null }))
  const edited = { ...photo("b"), caption: "New caption" }
  const matches = await matchAlbum(
    existing,
    [edited, photo("new"), photo("a")],
    async (name) => photo(name).bytes,
  )
  assert.deepEqual(
    matches.map((m) => m.previousName),
    ["b", null, "a"],
  )
})

test("cached matches use each identical copy once in album order", async () => {
  const [first] = await matchAlbum([], [photo("a")], async () => assert.fail())
  const existing = ["one", "two"].map((object_name) => ({
    object_name,
    content_hash: first.contentHash,
  }))
  const matches = await matchAlbum(
    existing,
    [photo("a"), photo("changed"), photo("a"), photo("a")],
    async () => assert.fail(),
  )
  assert.deepEqual(
    matches.map((m) => m.previousName),
    ["one", null, "two", null],
  )
})

test("an unreadable legacy file aborts matching", async () => {
  await assert.rejects(
    matchAlbum([{ object_name: "a", content_hash: null }], [photo("a")], async () => {
      throw new Error("download failed")
    }),
    /download failed/,
  )
})

test("stable IDs take precedence over byte matches and survive quality changes", async () => {
  const id = "a".repeat(32)
  const [legacy] = await matchAlbum(
    [{ object_name: "original", content_hash: null }],
    [{ ...photo("preview"), fotofiksId: id }],
    async () => photo("preview").bytes,
  )
  assert.equal(legacy.previousName, "original")
  assert.equal(legacy.fotofiksId, id)
  const existing = [{ object_name: "stored", fotofiks_id: id, content_hash: legacy.contentHash }]
  const result = await matchAlbum(
    existing,
    [photo("preview"), { ...photo("edited full"), fotofiksId: id }],
    async () => assert.fail(),
  )
  assert.deepEqual(
    result.map((item) => item.previousName),
    [null, "stored"],
  )
  const [different] = await matchAlbum(
    existing,
    [{ ...photo("preview"), fotofiksId: "b".repeat(32) }],
    async () => assert.fail(),
  )
  assert.equal(different.previousName, null)
  const [oldZip] = await matchAlbum(existing, [photo("preview")], async () => assert.fail())
  assert.equal(oldZip.fotofiksId, id)
})
