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

export function createRoom(userId: number, name: string) {
  const code = generateInviteCode()

  const newRoom = db
    .insert(rooms)
    .values({ name, code, createdBy: userId })
    .returning()
    .get()

  db.insert(roomMembers).values({ roomId: newRoom.id, userId }).run()

  return newRoom
}

export function deleteRoom(roomId: number, userId: number) {
  const room = db.select().from(rooms).where(eq(rooms.id, roomId)).get()

  if (!room) {
    return { status: 'not_found' as const }
  }

  if (room.createdBy !== userId) {
    return { status: 'forbidden' as const }
  }

  const deletedRoom = db
    .delete(rooms)
    .where(and(eq(rooms.id, roomId), eq(rooms.createdBy, userId)))
    .returning()
    .get()

  return { status: 'deleted' as const, room: deletedRoom }
}

export function joinRoomByCode(userId: number, code: string) {
  const room = db.select().from(rooms).where(eq(rooms.code, code)).get()
  if (!room) {
    throw new Error('Комната не найдена')
  }

  const existingMember = db
    .select()
    .from(roomMembers)
    .where(and(eq(roomMembers.roomId, room.id), eq(roomMembers.userId, userId)))
    .get()

  if (!existingMember) {
    db.insert(roomMembers).values({ roomId: room.id, userId }).run()
  }

  return room
}

export function leaveRoom(roomId: number, userId: number) {
  const room = db.select().from(rooms).where(eq(rooms.id, roomId)).get()

  if (!room) {
    return { status: 'not_found' as const }
  }

  if (room.createdBy === userId) {
    return { status: 'owner_cannot_leave' as const }
  }

  const deletedMember = db
    .delete(roomMembers)
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
    .returning()
    .get()

  if (!deletedMember) {
    return { status: 'not_member' as const }
  }

  return { status: 'left' as const, room }
}

export function getJoinedRooms(userId: number, query: string = '') {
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
    .all()
}

export function getUserRooms(userId: number, query: string = '') {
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
    .all()
}

export function isUserInRoom(userId: number, roomId: number): boolean {
  const member = db
    .select()
    .from(roomMembers)
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
    .get()

  return Boolean(member)
}

export function addMovieToWatchlist(data: {
  roomId: number
  movieId: number
  title: string
  mediaType: 'movie' | 'tv'
  posterPath?: string | null
  addedBy: number
}) {
  return db.insert(watchlist).values(data).returning().get()
}

export function removeMovieFromWatchlist(roomId: number, movieId: number) {
  const [deletedItem] = db
    .delete(watchlist)
    .where(and(eq(watchlist.roomId, roomId), eq(watchlist.movieId, movieId)))
    .returning()
    .all()

  return deletedItem ?? null
}

export function getUserRoomsWithMovies(userId: number, query: string = '') {
  const trimmed = query.trim()

  return db.query.rooms
    .findMany({
      where: (r, { and, like }) => {
        // Подзапрос: выбираем только те комнаты, где текущий пользователь состоит в room_members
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
            title: true,
            posterPath: true,
            status: true,
            createdAt: true
          }
        }
      }
    })
    .sync()
}

export function getRoomDetails(roomId: number) {
  return db
    .select({
      id: rooms.id,
      name: rooms.name,
      code: rooms.code,
      createdAt: rooms.createdAt,
      createdBy: rooms.createdBy
    })
    .from(rooms)
    .where(eq(rooms.id, roomId))
    .get()
}

export function getRoomWatchlist(roomId: number, query: string = '') {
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
    .where(and(eq(watchlist.roomId, roomId), like(watchlist.title, `%${query}%`)))
    .all()
}

export function updateWatchlistItemStatus(params: {
  roomId: number
  movieId: number
  mediaType?: MediaType
  status: WatchStatus
}) {
  const mediaType = params.mediaType ?? 'movie'
  console.log('Updating watchlist item status:', params)

  const [updatedItem] = db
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
    .all()

  return updatedItem ?? null
}
