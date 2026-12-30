import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto'

// OWASP's 32 MB setting for scrypt, chosen because the server has only 2 GB of memory
const options: ScryptOptions = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 32, options, (err, key) => (err ? reject(err) : resolve(key)))
  })
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await derive(password, salt)
  return `${salt.toString('base64')}:${key.toString('base64')}`
}

const unusedHash = `${Buffer.alloc(16).toString('base64')}:${Buffer.alloc(32).toString('base64')}`

// Does the same work when there is no user, so response time doesn't reveal which emails exist
export async function verifyPassword(password: string, stored: string | undefined): Promise<boolean> {
  const [salt = '', key = ''] = (stored ?? unusedHash).split(':')
  const actual = await derive(password, Buffer.from(salt, 'base64'))
  return timingSafeEqual(actual, Buffer.from(key, 'base64')) && stored !== undefined
}
