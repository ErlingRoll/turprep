import assert from "node:assert/strict"
import { test } from "node:test"
import { randomUUID } from "node:crypto"
import { crc32 } from "node:zlib"
import request from "supertest"
import { createApp } from "./app.js"
import { createFollowRepository, type FollowRepository } from "./follow-repository.js"
import { readFotofixAlbum } from "./fotofix.js"

const tripId = randomUUID()
const photoId = randomUUID()
const settings = "/api/trips/" + tripId + "/follow"
const guest = "/api/follow/" + tripId
const media = guest + "/media/" + photoId
const password = "1234abcd5678"
const header = "X-Trip-Password"

function api(overrides: Partial<FollowRepository> = {}) {
  return request(
    createApp({
      authService: {
        authenticate: async (token) =>
          token === "owner" || token === "member" ? { id: token, email: null, name: null } : null,
      },
      followRepository: {
        ...createFollowRepository(),
        owner: async (token, id, date) =>
          token === "owner" && id === tripId && (!date || date === "2027-01-01"),
        settings: async () => ({ passwords: [], days: [] }),
        ...overrides,
      },
    }),
  )
}

test("only owners can read or change follower settings, including album uploads", async () => {
  const client = api()
  await client.get(settings).expect(401)
  await client.get(settings).auth("member", { type: "bearer" }).expect(403)
  await client
    .post(settings + "/passwords")
    .auth("member", { type: "bearer" })
    .expect(403)
  await client
    .put(settings + "/days/2027-01-01/album")
    .auth("member", { type: "bearer" })
    .type("application/zip")
    .send(Buffer.alloc(4))
    .expect(403)
  await client
    .get(settings)
    .auth("owner", { type: "bearer" })
    .expect("Cache-Control", "no-store")
    .expect(200)
})

test("owners can generate multiple passwords and delete just one", async () => {
  const passwords: { id: string; password: string }[] = []
  const client = api({
    settings: async () => ({ passwords, days: [] }),
    addPassword: async (token, id, custom) => {
      assert.equal(token, "owner")
      assert.equal(id, tripId)
      assert.equal(custom, undefined)
      passwords.push({ id: randomUUID(), password: randomUUID().replaceAll("-", "").slice(0, 12) })
      return true
    },
    removePassword: async (_token, _id, removeId) => {
      passwords.splice(
        passwords.findIndex((p) => p.id === removeId),
        1,
      )
    },
  })
  for (let n = 0; n < 2; n++)
    await client
      .post(settings + "/passwords")
      .auth("owner", { type: "bearer" })
      .expect(200)
  const [first, second] = passwords
  const result = await client
    .delete(settings + "/passwords/" + first.id)
    .auth("owner", { type: "bearer" })
    .expect(200)
  assert.deepEqual(result.body.passwords, [second])
})

test("owners can set short codes and Unicode passwords, preserving case and rejecting duplicates", async () => {
  const passwords: { id: string; password: string }[] = []
  const client = api({
    settings: async () => ({ passwords, days: [] }),
    addPassword: async (_token, _id, value) => {
      assert.ok(value)
      if (passwords.some((p) => p.password === value)) return false
      passwords.push({ id: randomUUID(), password: value })
      return true
    },
    read: async (_id, value) =>
      passwords.some((p) => p.password === value) ? { name: "Reise", days: [] } : null,
  })
  const create = (value: string) =>
    client
      .post(settings + "/passwords")
      .auth("owner", { type: "bearer" })
      .send({ password: value })
  await create("1234").expect(200)
  const value = "Blåbær 50% 🏔️"
  const response = await create(" " + value + " ").expect(200)
  assert.equal(response.body.passwords[1].password, value)
  await create(value).expect(409)
  await client.get(guest).set(header, encodeURIComponent(value)).expect(200)
  await client.get(guest).set(header, encodeURIComponent(value.toLowerCase())).expect(403)
  await client.get(guest).set(header, "1234").expect(200)
})

test("invalid custom passwords never fall through to automatic generation", async () => {
  const client = api({ addPassword: async () => assert.fail("unexpected insert") })
  for (const value of ["", "  ", "abc\ndef", "a".repeat(65), null, 1234]) {
    await client
      .post(settings + "/passwords")
      .auth("owner", { type: "bearer" })
      .send({ password: value })
      .expect(400)
  }
  await client.get(guest).set(header, "%ZZ").expect(403)
})

test("hidden days cannot expose an album and dates must belong to the trip", async () => {
  const client = api()
  const put = (date: string) =>
    client
      .put(settings + "/days/" + date)
      .auth("owner", { type: "bearer" })
      .send({ published: false, albumPublished: true })
  await put("2027-02-30").expect(400)
  await put("2027-01-02").expect(403)
  await put("2027-01-01").expect(400)
})

test("a password must be provided outside the URL and revocation gates reads and comments", async () => {
  const client = api({ read: async () => null })
  await client.get(guest + "?password=" + password).expect(403)
  await client.get(guest).set(header, password).expect(403)
  await client.get(media).set(header, password).expect(403)
  await client
    .post(media + "/comments")
    .set(header, password)
    .send({ username: "Eva", message: "Hei" })
    .expect(403)
  await client
    .get("/api/trips/" + tripId)
    .set(header, password)
    .expect(401)
})

test("remembered access is checked on the requested trip for feeds, media and comments", async () => {
  const token = randomUUID()
  const tokenHeader = "X-Trip-Token"
  const other = "/api/follow/" + randomUUID()
  let revoked = false
  const client = api({
    read: async (id, credential, photo, comment) => {
      if (id !== tripId || revoked) return null
      if (typeof credential === "string") {
        return credential === password ? { name: "Tur", days: [], bookFirst: true, followToken: token } : null
      }
      if (credential.token !== token) return null
      if (!photo) return { name: "Tur", days: [], bookFirst: true, followToken: token }
      assert.equal(photo, photoId)
      return comment
        ? { ...comment, id: randomUUID(), createdAt: new Date().toISOString() }
        : tripId + "/" + photoId + ".jpg"
    },
    download: async () => new Blob(["image"]),
  })
  const first = await client.get(guest).set(header, password).expect(200)
  assert.equal(first.body.followToken, token)
  assert.equal(first.body.bookFirst, true)
  await client.get(guest).set(header, "wrong").expect(403)
  await client.get(other).set(tokenHeader, token).expect(403)
  await client.get(guest).set(tokenHeader, randomUUID()).expect(403)
  await client
    .get(guest)
    .set(tokenHeader, token)
    .expect("Vary", /X-Trip-Token/)
    .expect("Vary", /X-Trip-Password/)
    .expect(200, { name: "Tur", days: [], bookFirst: true })
  const getMedia = () => client.get(media).set(tokenHeader, token)
  const post = () =>
    client
      .post(media + "/comments")
      .set(tokenHeader, token)
      .send({ username: "Eva", message: "Hei" })
  await getMedia().expect(200)
  await post().expect(201)
  revoked = true
  await client.get(guest).set(tokenHeader, token).expect(403)
  await getMedia().expect(403)
  await post().expect(403)
})

test("follower tokens must be valid, unambiguous and outside the URL", async () => {
  const client = api({ read: async () => assert.fail("invalid credential reached repository") })
  await client.get(guest + "?token=" + randomUUID()).expect(403)
  await client.get(guest).set("X-Trip-Token", "invalid").expect(403)
  await client.get(guest).set("X-Trip-Token", randomUUID()).set(header, password).expect(403)
})

test("an untitled activity does not prevent followers from opening a trip", async () => {
  const activity = { title: null, startTime: null, endTime: null, allDay: true }
  const client = api({
    read: async () => ({
      name: "Norway",
      days: [
        {
          date: "2026-08-10",
          title: "Vi ankommer!",
          activities: [activity],
          albumTitle: null,
          media: [],
        },
      ],
    }),
  })
  const res = await client.get(guest).set(header, password).expect(200)
  assert.deepEqual(res.body.days[0].activities, [activity])
})

test("the guest response strips planner secrets and media storage paths", async () => {
  const client = api({
    read: async (id, pass) => {
      assert.equal(id, tripId)
      assert.equal(pass, password)
      return {
        name: "Tur",
        password,
        notes: "private",
        members: ["private"],
        days: [
          {
            date: "2027-01-01",
            title: "Fjord",
            notes: "private",
            stayLocation: {
              name: "Fjordhotell",
              latitude: 60.391234,
              longitude: 5.321234,
              address: "private",
              notes: "private",
            },
            activities: [
              {
                title: "Hike",
                startTime: "12:30",
                endTime: null,
                allDay: false,
                price: "private",
                placeAddress: "private",
                location: { latitude: 60.4, longitude: 5.32, placeId: "private" },
              },
              { title: "Walk", startTime: null, endTime: null, allDay: false, location: null },
            ],
            albumTitle: "Fotofix",
            media: [
              {
                id: photoId,
                kind: "photo",
                title: "",
                caption: "",
                cover: false,
                comments: [],
                objectName: "private",
              },
            ],
          },
        ],
      }
    },
  })
  const res = await client
    .get(guest)
    .set(header, password)
    .expect("Cache-Control", /no-store/)
    .expect(200)
  assert.equal(res.body.days[0].activities[0].startTime, "12:30")
  assert.deepEqual(res.body.days[0].stayLocation, {
    name: "Fjordhotell",
    latitude: 60.391234,
    longitude: 5.321234,
  })
  assert.deepEqual(
    res.body.days[0].activities.map((a: { location: unknown }) => a.location),
    [{ latitude: 60.4, longitude: 5.32 }, null],
  )
  assert(!res.text.includes("private") && !res.text.includes(password))
})

test("comment input is validated, trimmed and scoped to one photo", async () => {
  const client = api({
    read: async (id, pass, photo, comment) => {
      assert.deepEqual([id, pass, photo], [tripId, password, photoId])
      assert.deepEqual(comment, { username: "Ada", message: "Flott!" })
      return { ...comment, id: randomUUID(), createdAt: new Date().toISOString() }
    },
  })
  const post = (username: string, message: string) =>
    client
      .post(media + "/comments")
      .set(header, password)
      .send({ username, message })
  await post(" ", "Hei").expect(400)
  await post("Ada", "a".repeat(1001)).expect(400)
  await post(" Ada ", " Flott! ").expect(201)
})

// Minimal stored ZIP matching the format written by Fotofix's Python exporter.
function archive(files: Record<string, Buffer>) {
  const local: Buffer[] = [],
    central: Buffer[] = []
  let offset = 0
  for (const [name, bytes] of Object.entries(files)) {
    const path = Buffer.from(name)
    const entry = Buffer.alloc(30)
    entry.writeUInt32LE(0x04034b50)
    entry.writeUInt32LE(crc32(bytes), 14)
    entry.writeUInt32LE(bytes.length, 18)
    entry.writeUInt32LE(bytes.length, 22)
    entry.writeUInt16LE(path.length, 26)
    const record = Buffer.alloc(46)
    record.writeUInt32LE(0x02014b50)
    entry.copy(record, 6, 4)
    record.writeUInt32LE(offset, 42)
    local.push(entry, path, bytes)
    central.push(record, path)
    offset += entry.length + path.length + bytes.length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(central.length / 2, 8)
  end.writeUInt16LE(central.length / 2, 10)
  end.writeUInt32LE(Buffer.concat(central).length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...local, ...central, end])
}

test("Fotofix imports the cover, captions and video in gallery order without the viewer script", async () => {
  const zip = archive({
    "index.html": Buffer.from(
      '<header><h1>Tur</h1><img src="media/002.jpg"></header><figure><img src="media/002.jpg"><figcaption><h2>A &amp; B</h2><p>&lt;hei&gt;</p></figcaption></figure><figure><video src="media/001.mp4"></video></figure><script>bad()</script>',
    ),
    "media/001.mp4": Buffer.from("0000ftyp"),
    "media/001-poster.jpg": Buffer.from("ffd8ff", "hex"),
    "media/002.jpg": Buffer.from("ffd8ff", "hex"),
  })
  const album = await readFotofixAlbum(zip)
  assert.equal(album.title, "Tur")
  assert.deepEqual(
    album.items.map((i) => [i.cover, i.title, i.caption, i.contentType]),
    [
      [true, "A & B", "<hei>", "image/jpeg"],
      [false, "", "", "video/mp4"],
    ],
  )
})
test("invalid ZIPs, path traversal, remote references and mislabeled files are rejected", async () => {
  const file = Buffer.from("<script>bad()</script>")
  const figure = (path: string) => Buffer.from('<figure><img src="' + path + '"></figure>')
  await assert.rejects(readFotofixAlbum(archive({ "../test.jpg": file })))
  await assert.rejects(
    readFotofixAlbum(archive({ "index.html": figure("https://example.org/image.jpg") })),
  )
  await assert.rejects(
    readFotofixAlbum(archive({ "index.html": figure("media/001.jpg"), "media/001.jpg": file })),
  )
  await api()
    .put(settings + "/days/2027-01-01/album")
    .auth("owner", { type: "bearer" })
    .type("application/zip")
    .send(file)
    .expect(400)
})

test("Fotofiks IDs are imported and invalid or repeated IDs are rejected", async () => {
  const zip = (a: string, b: string) =>
    archive({
      "index.html": Buffer.from(
        `<figure data-fotofiks-id="${a}"><img src="media/001.jpg"></figure><figure data-fotofiks-id="${b}"><video src="media/002.mp4"></video></figure>`,
      ),
      "media/001.jpg": Buffer.from("ffd8ff", "hex"),
      "media/002.mp4": Buffer.from("0000ftyp"),
    })
  const one = "a".repeat(32),
    two = "b".repeat(32)
  assert.deepEqual(
    (await readFotofixAlbum(zip(one, two))).items.map((i) => i.fotofiksId),
    [one, two],
  )
  await assert.rejects(readFotofixAlbum(zip(one, one)), /Invalid Fotofiks ID/)
  await assert.rejects(readFotofixAlbum(zip("bad", two)), /Invalid Fotofiks ID/)
})

test("dated import checks the day, identity and previously imported media before changing an album", async () => {
  const id = "a".repeat(32)
  function make(date: string, ids = [id]) {
    const bytes = archive({
      "index.html": Buffer.from(
        `<header data-trip-date="${date}"><h1>Sample</h1></header><figure data-fotofiks-id="${id}"><img src="media/001.jpg"></figure>`,
      ),
      "media/001.jpg": Buffer.from("ffd8ff", "hex"),
    })
    const comment = Buffer.from(
      JSON.stringify({ format: "fotofiks-days-v1", date, ids, batch: "b".repeat(32) }),
    )
    bytes.writeUInt16LE(comment.length, bytes.length - 2)
    return Buffer.concat([bytes, comment])
  }
  let writes = 0
  const client = api({
    album: async () => {
      writes++
      return undefined
    },
  })
  const send = (bytes: Buffer) =>
    client
      .put(settings + "/days/2027-01-01/album?dated=1")
      .auth("owner", { type: "bearer" })
      .type("application/zip")
      .send(bytes)
  await send(make("2027-01-02")).expect(400)
  await send(make("2027-01-01", ["c".repeat(32)])).expect(400)
  await send(make("2027-01-01")).expect(200)
  assert.equal(writes, 1)
  const { safeDayUpdate } = await import("./album-matching.js")
  const previous = [{ object_name: "old", content_hash: null }]
  assert.equal(safeDayUpdate(previous, [{ previousName: null }]), false)
  assert.equal(safeDayUpdate(previous, [{ previousName: "old" }, { previousName: null }]), true)
})

test("multipart uploads are owner-only, ordered, idempotent and commit just one complete dated album", async () => {
  const { albumPartBytes } = await import("@turprep/models")
  const id = "f".repeat(32)
  const date = "2027-01-01"
  const jpg = Buffer.alloc(albumPartBytes + 700, 48)
  jpg.set([255, 216, 255])
  const bytes = archive({
    "index.html": Buffer.from(
      `<header data-trip-date="${date}"><h1>Trip</h1></header><figure data-fotofiks-id="${id}"><img src="media/001.jpg"></figure>`,
    ),
    "media/001.jpg": jpg,
  })
  const comment = Buffer.from(
    JSON.stringify({ format: "fotofiks-days-v1", date, ids: [id], batch: "e".repeat(32) }),
  )
  bytes.writeUInt16LE(comment.length, bytes.length - 2)
  const zip = Buffer.concat([bytes, comment])
  let writes = 0
  const client = api({
    album: async (_token, _trip, day, album) => {
      assert.equal(day, date)
      assert.deepEqual(await album!.items[0].load(), jpg)
      assert.equal(album!.items[0].fotofiksId, id)
      writes++
    },
  })
  const path = settings + "/days/" + date + "/uploads/" + randomUUID()
  const put = (offset: number, data: Buffer, token = "owner") =>
    client
      .put(path + "/" + offset + "?size=" + zip.length)
      .auth(token, { type: "bearer" })
      .type("application/zip")
      .send(data)
  const first = zip.subarray(0, albumPartBytes),
    last = zip.subarray(albumPartBytes)
  await put(0, last, "member").expect(403)
  await put(albumPartBytes, last).expect(404)
  await put(0, last).expect(400)
  await put(0, first).expect(200, { state: "receiving", received: albumPartBytes })
  await put(0, first).expect(200, { state: "receiving", received: albumPartBytes })
  await put(0, Buffer.alloc(albumPartBytes)).expect(409)
  assert.equal(writes, 0)
  await put(albumPartBytes, last).expect(200)
  await put(albumPartBytes, last).expect(200)
  await client.get(path).auth("member", { type: "bearer" }).expect(403)
  let state = "processing"
  for (let i = 0; state === "processing" && i < 100; i++) {
    await new Promise((r) => setTimeout(r, 10))
    state = (await client.get(path).auth("owner", { type: "bearer" }).expect(200)).body.state
  }
  assert.equal(state, "complete")
  await put(albumPartBytes, last).expect(200, { state: "complete", received: zip.length })
  assert.equal(writes, 1)
})

test("only the owner may compare and conditionally change text on an existing item", async () => {
  const path = settings + "/captions"
  const before = {
    id: photoId,
    date: "2027-01-01",
    position: 3,
    fotofiksId: "a".repeat(32),
    title: "Old",
    caption: "Text",
  }
  const after = { title: "Ny · Øy", caption: "" }
  let writes = 0
  const client = api({
    captions: async (token, id) => {
      assert.deepEqual([token, id], ["owner", tripId])
      return [before]
    },
    updateCaption: async (token, id, change) => {
      assert.deepEqual([token, id, change], ["owner", tripId, { before, after }])
      return ++writes === 1
    },
    album: async () => {
      throw new Error("must not replace album")
    },
  })
  await client.get(path).expect(401)
  await client.get(path).auth("member", { type: "bearer" }).expect(403)
  await client.patch(path).auth("member", { type: "bearer" }).send({ before, after }).expect(403)
  await client
    .get(path)
    .auth("owner", { type: "bearer" })
    .expect("Cache-Control", "no-store")
    .expect(200, [before])
  for (const invalid of [
    { before, after: { ...after, position: 5 } },
    { before, after: { ...after, caption: null } },
    { before: { ...before, fotofiksId: null }, after },
    { before, after: { ...after, title: "x".repeat(513) } },
  ])
    await client.patch(path).auth("owner", { type: "bearer" }).send(invalid).expect(400)
  for (const status of [204, 409])
    await client
      .patch(path)
      .auth("owner", { type: "bearer" })
      .send({ before, after })
      .expect(status)
  assert.equal(writes, 2)
})

test("caption matching ignores ordering, skips missing and ambiguous IDs and detects clears", async () => {
  const { CaptionTransferSchema, compareCaptions } = await import("@turprep/models")
  const items = Array.from({ length: 117 }, (_, i) => ({
    fotofiksId: i.toString(16).padStart(32, "0"),
    title: "Test",
    caption: "",
  }))
  const transfer = CaptionTransferSchema.parse({ type: "fotofiks:captions-v1", items })
  assert.equal(
    CaptionTransferSchema.safeParse({ ...transfer, items: [...items, items[0]] }).success,
    false,
  )
  const current = items
    .slice(1)
    .map((item, i) => ({ ...item, id: randomUUID(), date: "2027-01-01", position: i + 1 }))
  current[2].caption = "Clear this"
  const duplicate = { ...current[0], date: "2027-01-02", title: "Ambiguous", id: randomUUID() }
  assert.deepEqual(compareCaptions(transfer, [duplicate, ...current].reverse()), {
    skipped: 2,
    changes: [{ before: current[2], after: { title: "Test", caption: "" } }],
  })
})

test("book previews share downloads, check access on hits and keep the original intact", async () => {
  const { default: sharp } = await import("sharp")
  const original = await sharp({
    create: { width: 3000, height: 1800, channels: 3, background: "teal" },
  })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer()
  let path = tripId + "/" + photoId + ".jpg"
  let downloads = 0
  const client = api({
    read: async (trip, pass, id) =>
      trip === tripId && pass === password && id === photoId ? path : null,
    download: async () => {
      downloads++
      return new Blob([new Uint8Array(original)])
    },
  })
  const get = () =>
    client
      .get(media + "?preview=book")
      .set(header, password)
      .expect("Cache-Control", "private, no-store")
      .expect("Content-Type", "image/jpeg")
      .expect(200)
  const [a, b] = await Promise.all([get(), get()])
  assert.deepEqual(a.body, b.body)
  const info = await sharp(a.body).metadata()
  assert.deepEqual([info.width, info.height], [960, 1600])
  assert.ok(a.body.length < original.length)
  await get()
  await client
    .get(media + "?preview=book")
    .set(header, "wrong")
    .expect(403)
  assert.equal(downloads, 1)
  const full = await client.get(media).set(header, password).expect(200)
  assert.deepEqual(full.body, original)
  path = tripId + "/" + randomUUID() + ".jpg"
  await get()
  assert.equal(downloads, 3)
})

test("book previews release abandoned work without cancelling another reader", async () => {
  const { bookPreviews } = await import("./book-preview.js")
  const active: AbortSignal[] = []
  const preview = bookPreviews({
    ...createFollowRepository(),
    download: async (_key, signal) => {
      active.push(signal!)
      return new Promise<Blob>((_, reject) =>
        signal!.addEventListener("abort", () => reject(signal!.reason), { once: true }),
      )
    },
  })
  const readers = Array.from({ length: 4 }, () => new AbortController())
  const requests = ["a", "a", "b", "c"].map((key, i) => preview(key, readers[i].signal))
  assert.equal(active.length, 2)
  readers[0].abort()
  assert.equal(active[0].aborted, false)
  readers[3].abort()
  readers[1].abort()
  readers[2].abort()
  assert.deepEqual(await Promise.all(requests), [null, null, null, null])
  assert.equal(active.length, 2)
  assert.ok(active.every((s) => s.aborted))
})

test("video and unsupported preview sources fall back to their unchanged files", async () => {
  let ext = ".mp4"
  const client = api({
    read: async () => tripId + "/" + photoId + ext,
    download: async () => new Blob(["original"]),
  })
  for (const suffix of [".mp4", ".jpg"]) {
    ext = suffix
    const response = await client
      .get(media + "?preview=book")
      .set(header, password)
      .expect(200)
    assert.deepEqual(response.body, Buffer.from("original"))
  }
})
