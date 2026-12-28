import assert from "node:assert/strict"
import { test } from "node:test"
import { randomUUID } from "node:crypto"
import request from "supertest"
import { sourceBook } from "@turprep/models"
import { createApp } from "./app.js"
import { createFollowRepository } from "./follow-repository.js"

const trip = randomUUID()
const token = randomUUID()
const owner = "/api/trips/" + trip + "/follow/book"
const guest = "/api/follow/" + trip + "/book"
const page = {
  id: "a".repeat(32),
  span: 1,
  layout: "opener",
  style: "classic",
  chapter: "Sommer",
  description: "",
}
const book = {
  format: "fotofiks-book-v1",
  title: "Bok",
  count: "",
  introduction: "",
  theme: "book ink sans",
  cover: page.id,
  items: [page],
}

test("only owners can write complete Fotofiks spreads and remove layouts", async () => {
  const writes: unknown[] = []
  const client = request(
    createApp({
      authService: { authenticate: async (id) => ({ id, name: null, email: null }) },
      followRepository: {
        ...createFollowRepository(),
        owner: async (id, target) => id === "owner" && target === trip,
      },
      bookRepository: {
        available: async () => true,
        preference: async () => null,
        async saveBook(id, target, value) {
          assert.equal(id, "owner")
          assert.equal(target, trip)
          if (value?.title === "missing") return false
          writes.push(value)
          return true
        },
        async loadBook() {
          return null
        },
      },
    }),
  )
  await client.get(owner).auth("owner", { type: "bearer" }).expect(204)
  await client.get(owner).auth("member", { type: "bearer" }).expect(403)
  await client.put(owner).send(book).expect(401)
  await client.put(owner).auth("member", { type: "bearer" }).send(book).expect(403)
  await client.delete(owner).auth("member", { type: "bearer" }).expect(403)
  for (const invalid of [
    { cover: "b".repeat(32) },
    { items: [page, page] },
    { items: [{ ...page, span: 2, layout: "feature" }] },
    { theme: "book arbitrary" },
    { url: "secret" },
  ])
    await client
      .put(owner)
      .auth("owner", { type: "bearer" })
      .send({ ...book, ...invalid })
      .expect(400)
  await client
    .put(owner)
    .auth("owner", { type: "bearer" })
    .send({ ...book, title: "missing" })
    .expect(409)
  await client.put(owner).auth("owner", { type: "bearer" }).send(book).expect(204)
  await client.delete(owner).auth("owner", { type: "bearer" }).expect(204)
  assert.deepEqual(writes, [book, null])
})

test("only validated follower sessions receive published layouts, without comments or file paths", async () => {
  const id = randomUUID()
  const visible = { ...book, cover: id, items: [{ ...page, id }] }
  const client = request(
    createApp({
      bookRepository: {
        available: async () => true,
        preference: async () => null,
        async loadBook(target, credential) {
          return target === trip && credential === token ? visible : null
        },
        async saveBook() {
          return false
        },
      },
    }),
  )
  await client.get(guest).expect(403)
  await client.get(guest).set("X-Trip-Token", "invalid").expect(403)
  await client.get(guest).set("X-Trip-Token", token).set("X-Trip-Password", "test").expect(403)
  assert.equal((await client.get(guest).set("X-Trip-Token", randomUUID()).expect(200)).body, null)
  await client
    .get(guest)
    .set("X-Trip-Token", token)
    .expect("Cache-Control", /no-store/)
    .expect(200, visible)
})

test("a gallery or mixed book cannot drop, repeat or nest pages", () => {
  const next = { ...page, id: "b".repeat(32), span: 0, layout: "", chapter: "" }
  const first = { ...page, span: 2, layout: "feature" }
  sourceBook.parse({ ...book, items: [first, next] })
  sourceBook.parse({ ...book, theme: "", items: [{ ...next, id: page.id }, next] })
  assert.equal(
    sourceBook.safeParse({ ...book, items: [first, { ...next, chapter: "Orphan" }] }).success,
    false,
  )
  assert.equal(
    sourceBook.safeParse({ ...book, items: [first, { ...next, span: 1 }] }).success,
    false,
  )
})

test("only the trip owner can change the default and no layout is rewritten", async () => {
  let first = false
  const client = request(
    createApp({
      authService: { authenticate: async (id) => ({ id, name: null, email: null }) },
      followRepository: {
        ...createFollowRepository(),
        owner: async (id, target) => id === "owner" && target === trip,
      },
      bookRepository: {
        available: async () => true,
        async preference(id, target, value) {
          assert.equal(id, "owner")
          assert.equal(target, trip)
          if (value !== undefined) first = value
          return { bookFirst: first }
        },
        async saveBook() {
          return assert.fail()
        },
        async loadBook() {
          return null
        },
      },
    }),
  )
  await client
    .get(owner + "?preference=1")
    .auth("owner", { type: "bearer" })
    .expect(200, { bookFirst: false })
  await client.patch(owner).send({ bookFirst: true }).expect(401)
  await client.patch(owner).auth("member", { type: "bearer" }).send({ bookFirst: true }).expect(403)
  for (const invalid of [{ bookFirst: "yes" }, { bookFirst: true, layout: {} }, {}])
    await client.patch(owner).auth("owner", { type: "bearer" }).send(invalid).expect(400)
  assert.equal(first, false)
  for (const bookFirst of [true, false]) {
    await client
      .patch(owner)
      .auth("owner", { type: "bearer" })
      .send({ bookFirst })
      .expect(200, { bookFirst })
    await client
      .get(owner + "?preference=1")
      .auth("owner", { type: "bearer" })
      .expect(200, { bookFirst })
  }
})
