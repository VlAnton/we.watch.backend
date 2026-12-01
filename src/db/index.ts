import path from 'node:path'

import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'

import * as schema from './schema.js'

const dbPath = process.env.DATABASE_PATH || path.resolve(process.cwd(), 'app.db')
const sqlite = new Database(dbPath)
sqlite.pragma('journal_mode = WAL')

// Оборачиваем better-sqlite3 в Drizzle
export const db = drizzle(sqlite, { schema })
