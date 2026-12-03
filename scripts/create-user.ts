// Usage: pnpm user:create <username> <password> [--user] [--remote]
// Creates an admin by default (recovery path); --user creates a regular user.
// Hashes with the same scrypt driver nuxt-auth-utils uses, then upserts into D1 via wrangler.
import { execFileSync } from 'node:child_process'
import { Hash } from '@adonisjs/hash'
import { Scrypt } from '@adonisjs/hash/drivers/scrypt'

const args = process.argv.slice(2)
const remote = args.includes('--remote')
const role = args.includes('--user') ? 'user' : 'admin'
const [username, password] = args.filter(arg => !arg.startsWith('--'))

if (!username || !password) {
  console.error('Usage: pnpm user:create <username> <password> [--user] [--remote]')
  process.exit(1)
}
if (!/^[\w.-]{1,64}$/.test(username)) {
  console.error('Username may only contain letters, digits, ".", "_" or "-" (max 64)')
  process.exit(1)
}
if (password.length < 8) {
  console.error('Password must be at least 8 characters')
  process.exit(1)
}

const hash = await new Hash(new Scrypt({})).make(password)
// username is validated above and the hash is PHC ($, letters, digits, =, ,, +, /), so no quotes can appear.
const sql = `INSERT INTO users (username, password_hash, role) VALUES ('${username}', '${hash}', '${role}')
  ON CONFLICT(username) DO UPDATE SET password_hash = excluded.password_hash, role = excluded.role;`

execFileSync('pnpm', ['exec', 'wrangler', 'd1', 'execute', 'DB', remote ? '--remote' : '--local', '--command', sql], { stdio: 'inherit' })
console.log(`User "${username}" (${role}) saved (${remote ? 'remote' : 'local'}).`)
