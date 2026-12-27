import express, { type Router, type RequestHandler } from "express"
import { mkdtemp, rm, appendFile } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { z } from "zod"
import { albumPartBytes, maxDailyBytes, type AlbumUpload } from "@turprep/models"
import { readFotofixAlbum } from "./fotofix.js"
import { fingerprint } from "./album-matching.js"
import type { FollowRepository } from "./follow-repository.js"

type Upload = {
  directory: string
  total: number
  status: AlbumUpload
  hashes: Map<number, string>
  locked: boolean
  timer?: NodeJS.Timeout
}

const ttl = 30 * 60_000
const body = express.raw({ type: "application/zip", limit: albumPartBytes, inflate: false })
const path = "/days/:date/uploads/:uploadId"
const identity = z.object({ uploadId: z.uuid(), date: z.iso.date(), tripId: z.uuid() })

async function cleanup(upload: Upload) {
  if (!upload.directory) return
  try {
    await rm(upload.directory, { recursive: true, force: true })
    upload.directory = ""
  } catch {
    console.error("Unable to clean up temporary album upload")
  }
}

// Routes are nested under the owner-only trip router. Bytes are appended in order.
// The last part starts one background import. Retrying it cannot repeat the commit.
export function registerDayUploads(
  owner: Router,
  authorize: RequestHandler<Record<string, string>>,
  repository: FollowRepository,
) {
  const uploads = new Map<string, Upload>()
  function expire(key: string, upload: Upload) {
    clearTimeout(upload.timer)
    upload.timer = setTimeout(() => {
      if (upload.locked || upload.status.state === "processing") return expire(key, upload)
      uploads.delete(key)
      void cleanup(upload)
    }, ttl)
    upload.timer.unref()
  }
  async function finish(upload: Upload, token: string, tripId: string, date: string) {
    try {
      const album = await readFotofixAlbum(join(upload.directory, "day.zip")).catch(() => null)
      if (!album || album.day !== date) {
        upload.status.state = "invalid"
        return
      }
      const result = await repository.album(token, tripId, date, album)
      upload.status.state = result === "conflict" ? "conflict" : "complete"
    } catch {
      upload.status.state = "failed"
    } finally {
      await cleanup(upload)
    }
  }
  owner.get(path, authorize, (req, res) => {
    const parsed = identity.safeParse(req.params)
    if (!parsed.success) return void res.sendStatus(400)
    const { tripId, date, uploadId } = parsed.data
    const upload = uploads.get([tripId, date, uploadId].join("/"))
    if (!upload) return void res.sendStatus(404)
    res.json(upload.status)
  })
  owner.put(
    path + "/:offset",
    authorize,
    (req, res, next) => {
      if (!req.is("application/zip")) return void res.sendStatus(415)
      body(req, res, (err) => (err ? res.sendStatus(err.status === 413 ? 413 : 400) : next()))
    },
    async (req, res) => {
      const parsed = identity
        .extend({
          offset: z.coerce.number().int().min(0),
          size: z.coerce.number().int().positive().max(maxDailyBytes),
        })
        .safeParse({ ...req.params, size: req.query.size })
      if (!parsed.success || !Buffer.isBuffer(req.body)) return void res.sendStatus(400)
      const { tripId, date, uploadId, offset, size } = parsed.data
      if (
        offset % albumPartBytes ||
        offset >= size ||
        req.body.length !== Math.min(albumPartBytes, size - offset)
      )
        return void res.sendStatus(400)
      const key = [tripId, date, uploadId].join("/")
      let upload = uploads.get(key)
      if (!upload) {
        if (offset !== 0) return void res.sendStatus(404)
        // Bound concurrent staging space. No client-supplied path is used.
        const active = [...uploads.entries()].filter(
          ([, u]) => u.status.state === "receiving" || u.status.state === "processing",
        )
        if (active.length >= 16 || active.filter(([k]) => k.startsWith(tripId + "/")).length >= 2)
          return void res.sendStatus(429)
        upload = {
          directory: "",
          locked: false,
          hashes: new Map(),
          total: size,
          status: { received: 0, state: "receiving" },
        }
        uploads.set(key, upload)
      }
      if (upload.locked) return void res.sendStatus(503)
      if (size !== upload.total || offset > upload.status.received) return void res.sendStatus(409)
      const hash = fingerprint(req.body)
      if (offset < upload.status.received) {
        if (upload.hashes.get(offset) !== hash) return void res.sendStatus(409)
        return void res.json(upload.status)
      }
      if (upload.status.state !== "receiving") return void res.sendStatus(409)
      upload.locked = true
      expire(key, upload)
      try {
        if (!upload.directory) upload.directory = await mkdtemp(join(tmpdir(), "turprep-day-"))
        await appendFile(join(upload.directory, "day.zip"), req.body, { mode: 0o600 })
        upload.hashes.set(offset, hash)
        upload.status.received += req.body.length
        if (upload.status.received === size) {
          upload.status.state = "processing"
          void finish(upload, res.locals.token, tripId, date)
        }
        res.json(upload.status)
      } catch {
        // A failed append may have partially written the part. Never append it twice.
        uploads.delete(key)
        clearTimeout(upload.timer)
        await cleanup(upload)
        res.sendStatus(500)
      } finally {
        upload.locked = false
      }
    },
  )
}
