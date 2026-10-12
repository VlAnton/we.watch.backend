import dotenv from 'dotenv'
import { z } from 'zod'

dotenv.config()

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3000),
  HOST: z.string().default('127.0.0.1'),
  CORS_ORIGIN: z.string().default('*'),
  KINOPOISK_API_URL: z.url().default('https://kinopoiskapiunofficial.tech/api/v2.2'),
  KINOPOISK_API_KEY: z
    .string()
    .default('KINOPOISK_API_KEY обязателен для работы с фильмами'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET должен содержать минимум 32 символа')
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  console.error('❌ Ошибка в переменных окружения:')
  console.error(z.treeifyError(parsed.error))
  process.exit(1)
}

export const config = parsed.data
