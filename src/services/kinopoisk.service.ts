import { config } from '#config/env.js'

async function kinopoiskFetch<T>(
  endpoint: string,
  params: Record<string, string | number> = {}
): Promise<T> {
  const url = new URL(`${config.KINOPOISK_API_URL}${endpoint}`)

  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value))
  }

  const response = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      'X-API-KEY': config.KINOPOISK_API_KEY,
      'Content-Type': 'application/json'
    }
  })

  if (!response.ok) {
    throw new Error(`Ошибка Kinopoisk API: ${response.status} ${response.statusText}`)
  }

  return response.json() as Promise<T>
}

export async function searchFilms(keyword: string, page = 1) {
  return kinopoiskFetch('/v2.1/films/search-by-keyword', { keyword, page })
}

export async function getFilmDetails(id: number) {
  return kinopoiskFetch(`/v2.2/films/${id}`)
}
