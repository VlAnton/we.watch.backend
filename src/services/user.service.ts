import { eq, or } from 'drizzle-orm'

import { db } from '#db/index.js'
import { type NewUser, type User, users } from '#db/schema.js'

export async function findUserByLogin(loginOrEmail: string): Promise<User | undefined> {
  return db.query.users.findFirst({
    where: or(eq(users.email, loginOrEmail), eq(users.username, loginOrEmail))
  })
}

export async function createUser(data: Omit<NewUser, 'id' | 'createdAt'>): Promise<User> {
  const [createdUser] = await db.insert(users).values(data).returning()

  return createdUser
}

export async function findUserById(id: number): Promise<User | undefined> {
  return db.query.users.findFirst({
    where: eq(users.id, id)
  })
}
