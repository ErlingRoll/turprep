import { z } from "zod"
import { DateOnlySchema, TimeOnlySchema } from "./trip.js"

export const FollowPasswordSchema = z
  .string()
  .trim()
  .min(1)
  .refine((password) => Array.from(password).length <= 64 && !/\p{Cc}|\p{Cs}/u.test(password))

export const CreateFollowPasswordSchema = z.strictObject({
  password: FollowPasswordSchema.optional(),
})

export const FollowSettingsSchema = z.object({
  passwords: z.array(z.object({ id: z.uuid(), password: FollowPasswordSchema })),
  days: z.array(
    z.object({
      date: DateOnlySchema,
      published: z.boolean(),
      albumPublished: z.boolean(),
      albumTitle: z.string().nullable(),
      count: z.number().int().nonnegative(),
    }),
  ),
})

export const FollowVisibilitySchema = z
  .object({
    published: z.boolean(),
    albumPublished: z.boolean(),
  })
  .refine((value) => !value.albumPublished || value.published)

export const PhotoCommentInputSchema = z.object({
  username: z.string().trim().min(1).max(40),
  message: z.string().trim().min(1).max(1000),
})
export const PhotoCommentSchema = PhotoCommentInputSchema.extend({
  id: z.uuid(),
  createdAt: z.iso.datetime({ offset: true }),
})
export const FollowMediaSchema = z.object({
  id: z.uuid(),
  kind: z.enum(["photo", "video"]),
  title: z.string(),
  caption: z.string(),
  cover: z.boolean(),
  comments: z.array(PhotoCommentSchema),
})
export const FollowTokenSchema = z.uuid()
const FollowLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
})
export const FollowTripSchema = z.object({
  name: z.string(),
  days: z.array(
    z.object({
      date: DateOnlySchema,
      title: z.string().nullable(),
      stayLocation: FollowLocationSchema.extend({ name: z.string().nullable() }).nullish(),
      activities: z.array(
        z.object({
          title: z.string().nullable(),
          startTime: TimeOnlySchema.nullable(),
          endTime: TimeOnlySchema.nullable(),
          allDay: z.boolean(),
          location: FollowLocationSchema.nullish(),
        }),
      ),
      albumTitle: z.string().nullable(),
      media: z.array(FollowMediaSchema),
    }),
  ),
})

export const FollowResponseSchema = FollowTripSchema.extend({
  followToken: FollowTokenSchema.optional(),
})

export type FollowSettings = z.infer<typeof FollowSettingsSchema>
export type FollowVisibility = z.infer<typeof FollowVisibilitySchema>
export type FollowTrip = z.infer<typeof FollowTripSchema>
export type FollowMedia = z.infer<typeof FollowMediaSchema>
export type PhotoCommentInput = z.infer<typeof PhotoCommentInputSchema>
