import type { Express, RequestHandler } from "express"
import { z } from "zod"
import { FollowTokenSchema, sourceBook, publishedBook } from "@turprep/models"
import type { FollowRepository } from "./follow-repository.js"
import type { books } from "./book-repository.js"

export function registerBookRoutes(
  app: Express,
  follow: FollowRepository,
  repository: typeof books,
) {
  const ownerPath = "/api/trips/:tripId/follow/book"
  const manage: RequestHandler<{ tripId: string }> = async (req, res) => {
    res.set("Cache-Control", "no-store")
    const { tripId } = req.params
    const token = res.locals.token
    if (!token || !z.uuid().safeParse(tripId).success || !(await follow.owner(token, tripId)))
      return void res.sendStatus(403)
    if (req.method === "GET") {
      return void res.sendStatus((await repository.available(token, tripId)) ? 204 : 503)
    }
    const layout = req.method === "DELETE" ? null : sourceBook.safeParse(req.body).data
    if (layout === undefined) return void res.sendStatus(400)
    const saved = await repository.saveBook(token, tripId, layout)
    res.sendStatus(saved === false ? 409 : 204)
  }
  app.get(ownerPath, manage)
  app.put(ownerPath, manage)
  app.delete(ownerPath, manage)
  app.get("/api/follow/:tripId/book", async (req, res) => {
    const token = FollowTokenSchema.safeParse(res.locals.credential?.token)
    if (!token.success) return void res.sendStatus(403)
    const layout = await repository.loadBook(req.params.tripId, token.data)
    res.json(publishedBook.nullable().parse(layout))
  })
}
