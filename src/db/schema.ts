import { relations, sql } from 'drizzle-orm'
import { integer, sqliteTable, text, unique, uniqueIndex } from 'drizzle-orm/sqlite-core'

export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  username: text('username').notNull().unique(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: text('role', { enum: ['user', 'admin'] })
    .notNull()
    .default('user'),
  createdAt: text('created_at').default(sql`(CURRENT_TIMESTAMP)`)
})

export const rooms = sqliteTable('rooms', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  code: text('code').notNull().unique(),
  createdBy: integer('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: text('created_at').default(sql`(CURRENT_TIMESTAMP)`)
})

export const roomMembers = sqliteTable(
  'room_members',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    roomId: integer('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    joinedAt: text('joined_at').default(sql`(CURRENT_TIMESTAMP)`)
  },
  (table) => [unique().on(table.roomId, table.userId)]
)

export const watchlist = sqliteTable(
  'watchlist',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    roomId: integer('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    movieId: integer('movie_id').notNull(), // ID фильма из TMDB
    title: text('title').notNull(),
    posterPath: text('poster_path'),
    addedBy: integer('added_by')
      .notNull()
      .references(() => users.id),
    status: text('status', { enum: ['to_watch', 'watched'] })
      .notNull()
      .default('to_watch'),
    createdAt: text('created_at').default(sql`(CURRENT_TIMESTAMP)`),
    mediaType: text('media_type', { enum: ['movie', 'tv'] })
      .notNull()
      .default('movie')
  },
  (table) => [unique().on(table.roomId, table.movieId)]
)

export const roomsRelations = relations(rooms, ({ many }) => ({
  members: many(roomMembers),
  watchlist: many(watchlist)
}))

export const roomMembersRelations = relations(roomMembers, ({ one }) => ({
  room: one(rooms, {
    fields: [roomMembers.roomId],
    references: [rooms.id]
  })
}))

export const watchlistRelations = relations(watchlist, ({ one }) => ({
  room: one(rooms, {
    fields: [watchlist.roomId],
    references: [rooms.id]
  })
}))

export const watchlistRatings = sqliteTable(
  'watchlist_ratings',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    roomId: integer('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    movieId: integer('movie_id').notNull(),
    mediaType: text('media_type', { enum: ['movie', 'tv'] })
      .notNull()
      .default('movie'),
    rating: integer('rating').notNull(),
    updatedAt: text('updated_at')
      .notNull()
      .default(sql`(datetime('now'))`)
  },
  (table) => [
    uniqueIndex('room_user_media_idx').on(
      table.roomId,
      table.userId,
      table.movieId,
      table.mediaType
    )
  ]
)

export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert

export type Room = typeof rooms.$inferSelect
export type WatchlistItem = typeof watchlist.$inferSelect
