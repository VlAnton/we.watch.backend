import { randomBytes } from 'node:crypto'

import { and, countDistinct, eq, like, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'

import { db } from '#db/index.js'
import { roomMembers, rooms, watchlist } from '#db/schema.js'

import { MediaType } from './rating.service.js'

export type WatchStatus = 'to_watch' | 'watched'

function generateInviteCode(): string {
  return `W-${randomBytes(3).toString('hex').toUpperCase()}`
}

export async function createRoom(userId: number, name: string) {
  const code = generateInviteCode()

  const [newRoom] = await db
    .insert(rooms)
    .values({ name, code, createdBy: userId })
    .returning()

  await db.insert(roomMembers).values({ roomId: newRoom.id, userId })

  return newRoom
}

export async function deleteRoom(roomId: number, userId: number) {
  const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId)).limit(1)

  if (!room) {
    return { status: 'not_found' as const }
  }

  if (room.createdBy !== userId) {
    return { status: 'forbidden' as const }
  }

  const [deletedRoom] = await db
    .delete(rooms)
    .where(and(eq(rooms.id, roomId), eq(rooms.createdBy, userId)))
    .returning()

  return { status: 'deleted' as const, room: deletedRoom }
}

export async function joinRoomByCode(userId: number, code: string) {
  const [room] = await db.select().from(rooms).where(eq(rooms.code, code)).limit(1)

  if (!room) {
    throw new Error('Комната не найдена')
  }

  const [existingMember] = await db
    .select()
    .from(roomMembers)
    .where(and(eq(roomMembers.roomId, room.id), eq(roomMembers.userId, userId)))
    .limit(1)

  if (!existingMember) {
    await db.insert(roomMembers).values({ roomId: room.id, userId })
  }

  return room
}

export async function leaveRoom(roomId: number, userId: number) {
  const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId)).limit(1)

  if (!room) {
    return { status: 'not_found' as const }
  }

  if (room.createdBy === userId) {
    return { status: 'owner_cannot_leave' as const }
  }

  const [deletedMember] = await db
    .delete(roomMembers)
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
    .returning()

  if (!deletedMember) {
    return { status: 'not_member' as const }
  }

  return { status: 'left' as const, room }
}

export async function getJoinedRooms(userId: number, query: string = '') {
  const trimmedQuery = query.trim()

  const currentMember = alias(roomMembers, 'current_member')
  const allMembers = alias(roomMembers, 'all_members')

  const filters = [eq(currentMember.userId, userId)]

  if (trimmedQuery.length > 0) {
    filters.push(like(rooms.name, `%${trimmedQuery}%`))
  }

  return db
    .select({
      id: rooms.id,
      name: rooms.name,
      code: rooms.code,
      createdBy: rooms.createdBy,
      createdAt: rooms.createdAt,
      moviesCount: countDistinct(watchlist.id),
      membersCount: countDistinct(allMembers.id)
    })
    .from(currentMember)
    .innerJoin(rooms, eq(currentMember.roomId, rooms.id))
    .leftJoin(watchlist, eq(watchlist.roomId, rooms.id))
    .leftJoin(allMembers, eq(allMembers.roomId, rooms.id))
    .where(and(...filters))
    .groupBy(rooms.id)
}

export async function getUserRooms(userId: number, query: string = '') {
  const trimmedQuery = query.trim()

  const currentMember = alias(roomMembers, 'current_member')
  const allMembers = alias(roomMembers, 'all_members')

  const filters = [eq(rooms.createdBy, userId)]

  if (trimmedQuery.length > 0) {
    filters.push(like(rooms.name, `%${trimmedQuery}%`))
  }

  return db
    .select({
      id: rooms.id,
      name: rooms.name,
      code: rooms.code,
      createdAt: rooms.createdAt,
      createdBy: rooms.createdBy,
      moviesCount: countDistinct(watchlist.id),
      membersCount: countDistinct(allMembers.id)
    })
    .from(currentMember)
    .innerJoin(rooms, eq(currentMember.roomId, rooms.id))
    .leftJoin(watchlist, eq(watchlist.roomId, rooms.id))
    .leftJoin(allMembers, eq(allMembers.roomId, rooms.id))
    .where(and(...filters))
    .groupBy(rooms.id)
}

export async function isUserInRoom(userId: number, roomId: number): Promise<boolean> {
  const [member] = await db
    .select()
    .from(roomMembers)
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
    .limit(1)

  return Boolean(member)
}

export async function addMovieToWatchlist(data: {
  roomId: number
  movieId: number
  title: string
  mediaType: 'movie' | 'tv'
  posterPath?: string | null
  addedBy: number
}) {
  const [addedItem] = await db.insert(watchlist).values(data).returning()

  return addedItem
}

export async function removeMovieFromWatchlist(roomId: number, movieId: number) {
  const [deletedItem] = await db
    .delete(watchlist)
    .where(and(eq(watchlist.roomId, roomId), eq(watchlist.movieId, movieId)))
    .returning()

  return deletedItem ?? null
}

export async function getUserRoomsWithMovies(userId: number, query: string = '') {
  const trimmed = query.trim()

  return db.query.rooms.findMany({
    where: (r, { and, like }) => {
      const isMember = sql`${r.id} IN (
        SELECT room_id FROM room_members WHERE user_id = ${userId}
      )`

      if (trimmed.length > 0) {
        return and(isMember, like(r.name, `%${trimmed}%`))
      }

      return isMember
    },
    with: {
      watchlist: {
        columns: {
          id: true,
          movieId: true,
          mediaType: true,
          title: true,
          posterPath: true,
          status: true,
          createdAt: true
        }
      }
    }
  })
}

export async function getRoomDetails(roomId: number) {
  const [room] = await db
    .select({
      id: rooms.id,
      name: rooms.name,
      code: rooms.code,
      createdAt: rooms.createdAt,
      createdBy: rooms.createdBy
    })
    .from(rooms)
    .where(eq(rooms.id, roomId))
    .limit(1)

  return room
}

export async function getRoomWatchlist(roomId: number, query: string = '') {
  const trimmed = query.trim()
  const filters = [eq(watchlist.roomId, roomId)]

  if (trimmed.length > 0) {
    filters.push(like(watchlist.title, `%${trimmed}%`))
  }

  return db
    .select({
      id: watchlist.id,
      mediaType: watchlist.mediaType,
      movieId: watchlist.movieId,
      title: watchlist.title,
      posterPath: watchlist.posterPath,
      status: watchlist.status,
      addedBy: watchlist.addedBy,
      createdAt: watchlist.createdAt
    })
    .from(watchlist)
    .where(and(...filters))
}

export async function updateWatchlistItemStatus(params: {
  roomId: number
  movieId: number
  mediaType?: MediaType
  status: WatchStatus
}) {
  const mediaType = params.mediaType ?? 'movie'

  const [updatedItem] = await db
    .update(watchlist)
    .set({ status: params.status })
    .where(
      and(
        eq(watchlist.roomId, params.roomId),
        eq(watchlist.movieId, params.movieId),
        eq(watchlist.mediaType, mediaType)
      )
    )
    .returning()

  return updatedItem ?? null
}
