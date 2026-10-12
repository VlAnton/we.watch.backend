import { eq, or } from 'drizzle-orm'

import { db } from '#db/index.js'
import { type NewUser, type User, users } from '#db/schema.js'

export function findUserByLogin(loginOrEmail: string): User | undefined {
  return db.query.users
    .findFirst({
      where: or(eq(users.email, loginOrEmail), eq(users.username, loginOrEmail))
    })
    .sync()
}

export function createUser(data: Omit<NewUser, 'id' | 'createdAt'>): User {
  const [createdUser] = db.insert(users).values(data).returning().all()

  return createdUser
}
