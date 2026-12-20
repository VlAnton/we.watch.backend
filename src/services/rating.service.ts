import { and, eq, sql } from 'drizzle-orm'

import { db } from '#db/index.js'
import { users, watchlistRatings } from '#db/schema.js'

import { isUserInRoom } from './room.service.js'

export type MediaType = 'movie' | 'tv'

export async function rateMediaInRoom(params: {
  roomId: number
  userId: number
  movieId: number
  mediaType: MediaType
  rating: number
}) {
  if (!(await isUserInRoom(params.userId, params.roomId))) {
    throw new Error('Вы не являетесь участником этой комнаты')
  }

  const [saved] = await db
    .insert(watchlistRatings)
    .values({
      roomId: params.roomId,
      userId: params.userId,
      movieId: params.movieId,
      mediaType: params.mediaType,
      rating: params.rating
    })
    .onConflictDoUpdate({
      target: [
        watchlistRatings.roomId,
        watchlistRatings.userId,
        watchlistRatings.movieId,
        watchlistRatings.mediaType
      ],
      set: {
        rating: params.rating,
        updatedAt: sql`(datetime('now'))`
      }
    })
    .returning()

  return saved
}

export async function getMediaRatingsInRoom(
  roomId: number,
  movieId: number,
  mediaType: MediaType = 'movie'
) {
  const rows = await db
    .select({
      userId: watchlistRatings.userId,
      username: users.username,
      rating: watchlistRatings.rating,
      updatedAt: watchlistRatings.updatedAt
    })
    .from(watchlistRatings)
    .innerJoin(users, eq(watchlistRatings.userId, users.id))
    .where(
      and(
        eq(watchlistRatings.roomId, roomId),
        eq(watchlistRatings.movieId, movieId),
        eq(watchlistRatings.mediaType, mediaType)
      )
    )

  const average =
    rows.length > 0
      ? Number((rows.reduce((sum, r) => sum + r.rating, 0) / rows.length).toFixed(1))
      : null

  return {
    average,
    ratings: rows
  }
}

export async function getAllRoomRatings(roomId: number) {
  return db
    .select({
      movieId: watchlistRatings.movieId,
      mediaType: watchlistRatings.mediaType,
      userId: watchlistRatings.userId,
      username: users.username,
      rating: watchlistRatings.rating
    })
    .from(watchlistRatings)
    .innerJoin(users, eq(watchlistRatings.userId, users.id))
    .where(eq(watchlistRatings.roomId, roomId))
}

export async function deleteMediaRatingInRoom(params: {
  roomId: number
  userId: number
  movieId: number
  mediaType: MediaType
}) {
  if (!(await isUserInRoom(params.userId, params.roomId))) {
    throw new Error('Вы не являетесь участником этой комнаты')
  }

  await db
    .delete(watchlistRatings)
    .where(
      and(
        eq(watchlistRatings.roomId, params.roomId),
        eq(watchlistRatings.userId, params.userId),
        eq(watchlistRatings.movieId, params.movieId),
        eq(watchlistRatings.mediaType, params.mediaType)
      )
    )
}
