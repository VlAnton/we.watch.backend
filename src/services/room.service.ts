import { randomBytes } from 'node:crypto'

import { and, eq, like, sql } from 'drizzle-orm'

import { db } from '#db/index.js'
import { roomMembers, rooms, watchlist } from '#db/schema.js'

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

export function getUserRooms(userId: number, query: string = '') {
  const trimmedQuery = query.trim()
  const filters = [eq(roomMembers.userId, userId)]

  if (trimmedQuery.length > 0) {
    filters.push(like(rooms.name, `%${trimmedQuery}%`))
  }
  return db
    .select({
      id: rooms.id,
      name: rooms.name,
      code: rooms.code,
      createdAt: rooms.createdAt
    })
    .from(roomMembers)
    .innerJoin(rooms, eq(roomMembers.roomId, rooms.id))
    .where(and(...filters))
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
            movieId: true, // TMDB ID фильма
            title: true,
            posterPath: true,
            status: true,
            createdAt: true
          }
        }
      }
    })
    .sync() // .sync() для синхронного драйвера better-sqlite3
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
