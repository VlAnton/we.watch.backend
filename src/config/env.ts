import dotenv from 'dotenv'
import { z } from 'zod'

dotenv.config()

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3000),
  HOST: z.string().default('127.0.0.1'),
  CORS_ORIGIN: z.string().default('*'),

  TMDB_API_URL: z.url().default('https://api.themoviedb.org/3'),
  TMDB_API_READ_ACCESS_TOKEN: z
    .string()
    .default('TMDB_API_READ_ACCESS_TOKEN обязателен для работы с фильмами'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET должен содержать минимум 32 символа'),

  TURSO_DATABASE_URL: z.string().default('file:./app.db'),
  TURSO_AUTH_TOKEN: z.string().optional()
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  console.error('❌ Ошибка в переменных окружения:')
  console.error(z.treeifyError(parsed.error))
  process.exit(1)
}

export const config = parsed.data
