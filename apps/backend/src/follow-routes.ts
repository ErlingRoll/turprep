import { bookPreviews } from "./book-preview.js"
import { registerDayUploads } from "./day-uploads.js"
import express, { type Express, type RequestHandler } from "express"
import { z } from "zod"
import {
  CreateFollowPasswordSchema,
  CaptionChangeSchema,
  StoredCaptionSchema,
  DateOnlySchema,
  FollowPasswordSchema,
  FollowResponseSchema,
  FollowSettingsSchema,
  FollowTokenSchema,
  FollowTripSchema,
  FollowVisibilitySchema,
  PhotoCommentInputSchema,
  PhotoCommentSchema,
} from "@turprep/models"
import { maxAlbumBytes, readFotofixAlbum } from "./fotofix.js"
import type { FollowRepository } from "./follow-repository.js"

export function registerFollowRoutes(
  app: Express,
  auth: RequestHandler,
  repository: FollowRepository,
) {
  const owner = express.Router({ mergeParams: true })
  app.use("/api/trips/:tripId/follow", auth, owner)
  const authorize: RequestHandler<Record<string, string>> = async (req, res, next) => {
    res.set("Cache-Control", "no-store")
    const { tripId, date } = req.params
    if (
      !z.uuid().safeParse(tripId).success ||
      (date !== undefined && !DateOnlySchema.safeParse(date).success)
    ) {
      res.sendStatus(400)
      return
    }
    if (!(await repository.owner(res.locals.token, tripId, date))) {
      res.sendStatus(403)
      return
    }
    next()
  }
  const settings: RequestHandler<Record<string, string>> = async (req, res) => {
    res.json(
      FollowSettingsSchema.parse({
        ...(await repository.settings(res.locals.token, req.params.tripId)),
        multipart: true,
      }),
    )
  }
  owner.get("/", authorize, settings)
  owner.post(
    "/passwords",
    authorize,
    async (req, res, next) => {
      const input = CreateFollowPasswordSchema.safeParse(req.body === undefined ? {} : req.body)
      if (!input.success) return void res.sendStatus(400)
      const created = await repository.addPassword(
        res.locals.token,
        req.params.tripId,
        input.data.password,
      )
      if (!created) return void res.sendStatus(409)
      next()
    },
    settings,
  )
  owner.delete(
    "/passwords/:id",
    authorize,
    async (req, res, next) => {
      if (!z.uuid().safeParse(req.params.id).success) return void res.sendStatus(400)
      await repository.removePassword(res.locals.token, req.params.tripId, req.params.id)
      next()
    },
    settings,
  )
  owner.put(
    "/days/:date",
    authorize,
    async (req, res, next) => {
      const input = FollowVisibilitySchema.safeParse(req.body)
      if (!input.success) return void res.sendStatus(400)
      await repository.visibility(res.locals.token, req.params.tripId, req.params.date, input.data)
      next()
    },
    settings,
  )
  owner.get("/captions", authorize, async (req, res) => {
    const rows = await repository.captions(res.locals.token, req.params.tripId)
    res.json(StoredCaptionSchema.array().parse(rows))
  })
  owner.patch("/captions", authorize, async (req, res) => {
    const input = CaptionChangeSchema.safeParse(req.body)
    if (!input.success) return void res.sendStatus(400)
    const saved = await repository.updateCaption(res.locals.token, req.params.tripId, input.data)
    res.sendStatus(saved ? 204 : 409)
  })
  registerDayUploads(owner, authorize, repository)
  const albumPath = "/days/:date/album"
  owner.put(
    albumPath,
    authorize,
    (req, res, next) => {
      if (!req.is("application/zip")) return void res.sendStatus(415)
      express.raw({ type: "application/zip", limit: maxAlbumBytes, inflate: false })(
        req,
        res,
        (err) => {
          if (err) return void res.sendStatus(err.status === 413 ? 413 : 400)
          next()
        },
      )
    },
    async (req, res, next) => {
      const album = await readFotofixAlbum(req.body).catch(() => null)
      if (
        !album ||
        (album.day && album.day !== req.params.date) ||
        (req.query.dated === "1" && !album.day)
      )
        return void res.sendStatus(400)
      const result = await repository.album(
        res.locals.token,
        req.params.tripId,
        req.params.date,
        album,
      )
      if (result === "conflict") return void res.sendStatus(409)
      next()
    },
    settings,
  )
  owner.delete(
    albumPath,
    authorize,
    async (req, res, next) => {
      await repository.album(res.locals.token, req.params.tripId, req.params.date, null)
      next()
    },
    settings,
  )

  const preview = bookPreviews(repository)
  const guest = express.Router({ mergeParams: true })
  app.use("/api/follow/:tripId", guest)
  guest.use((req, res, next) => {
    res.set({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" })
    res.vary("X-Trip-Password").vary("X-Trip-Token")
    if (!z.uuid().safeParse(req.params.tripId).success) return void res.sendStatus(403)
    const token = req.header("X-Trip-Token")
    if (token !== undefined) {
      const parsed = FollowTokenSchema.safeParse(token)
      if (!parsed.success || req.header("X-Trip-Password") !== undefined)
        return void res.sendStatus(403)
      res.locals.credential = { token: parsed.data }
      return next()
    }
    // The browser percent-encodes UTF-8 for this ASCII header. Old hex passwords pass through.
    let decoded: string
    try {
      decoded = decodeURIComponent(req.header("X-Trip-Password") ?? "")
    } catch {
      return void res.sendStatus(403)
    }
    const password = FollowPasswordSchema.safeParse(decoded)
    if (!password.success) return void res.sendStatus(403)
    res.locals.credential = password.data
    next()
  })
  guest.get<Record<string, string>>("/", async (req, res) => {
    const data = await repository.read(req.params.tripId, res.locals.credential)
    if (!data) return void res.sendStatus(403)
    const schema =
      typeof res.locals.credential === "string" ? FollowResponseSchema : FollowTripSchema
    res.json(schema.parse(data))
  })
  guest.get<Record<string, string>>("/media/:id", async (req, res) => {
    const { tripId, id } = req.params
    if (!z.uuid().safeParse(id).success) return void res.sendStatus(400)
    const key = await repository.read(tripId, res.locals.credential, id)
    if (!key) return void res.sendStatus(403)
    const path = z
      .string()
      .startsWith(tripId + "/")
      .regex(/^[a-f0-9-]{36}\/[a-f0-9-]{36}\.(jpg|png|mp4)$/)
      .parse(key)
    if (res.destroyed) return
    if (req.query.preview === "book" && !path.endsWith(".mp4")) {
      const controller = new AbortController()
      res.once("close", () => controller.abort())
      const result = await preview(path, controller.signal)
      if (res.destroyed) return
      if (!result) return void res.set("Retry-After", "1").sendStatus(503)
      res.type(result.type).send(result.bytes)
      return
    }
    const file = await repository.download(path)
    res.type(
      path.endsWith(".mp4") ? "video/mp4" : path.endsWith(".png") ? "image/png" : "image/jpeg",
    )
    res.send(Buffer.from(await file.arrayBuffer()))
  })
  guest.post<Record<string, string>>("/media/:id/comments", async (req, res) => {
    const { tripId, id } = req.params
    const input = PhotoCommentInputSchema.safeParse(req.body)
    if (!input.success || !z.uuid().safeParse(id).success) return void res.sendStatus(400)
    const data = await repository.read(tripId, res.locals.credential, id, input.data)
    if (!data) return void res.sendStatus(403)
    res.status(201).json(PhotoCommentSchema.parse(data))
  })
}
