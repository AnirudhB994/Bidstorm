import { PrismaPg } from '@prisma/adapter-pg'
import { Redis } from 'ioredis'
import { inject } from 'vitest'
import { PrismaClient } from '../src/generated/prisma/client.ts'

export const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: inject('coreDatabaseUrl') }) })
export const redis = new Redis(inject('redisUrl'))
