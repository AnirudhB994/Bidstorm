import type { TestProject } from 'vitest/node'
import { startDatabases } from './databases.ts'

declare module 'vitest' {
  interface ProvidedContext {
    coreDatabaseUrl: string
    biddingDatabaseUrl: string
    redisUrl: string
  }
}

// Runs once for the whole test run
export default async function setup(project: TestProject) {
  const { coreDatabaseUrl, biddingDatabaseUrl, redisUrl, stop } = await startDatabases()
  project.provide('coreDatabaseUrl', coreDatabaseUrl)
  project.provide('biddingDatabaseUrl', biddingDatabaseUrl)
  project.provide('redisUrl', redisUrl)
  return stop
}
