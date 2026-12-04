// End-to-end API tests against the production build running on workerd (`wrangler dev`)
// with an isolated, throw-away D1 database. Run with `pnpm test:e2e` (builds first).
import assert from 'node:assert/strict'
import { spawn, execFileSync, type ChildProcess } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { totpAt } from '../server/utils/totp.ts'

const ROOT = new URL('..', import.meta.url).pathname
const PORT = 8800 + Math.floor(Math.random() * 100)
const BASE = `http://127.0.0.1:${PORT}`
const ENV_ADMIN = { username: 'root', password: 'root-pass-123456' }
const TURNSTILE_TOKEN = 'XXXX.DUMMY.TOKEN.XXXX' // accepted by Cloudflare's always-pass test secret

let server: ChildProcess | undefined
let persistDir = ''

// ---------- tiny HTTP client with a cookie jar ----------

/** Union of the response fields these tests read (every route returns a subset). */
interface ApiBody {
  step?: 'done' | 'verify' | 'setup'
  secret?: string
  uri?: string
  ok?: boolean
  message?: string
  mustChangePassword?: boolean
  secure?: unknown
  user?: { id: number, username: string, role: string, mustChangePassword?: boolean }
  draw?: { bets: { createdBy?: string }[] }
}

class Client {
  cookies = new Map<string, string>()

  async call(method: string, path: string, body?: unknown) {
    const headers: Record<string, string> = { accept: 'application/json' }
    if (this.cookies.size) headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ')
    if (body !== undefined) headers['content-type'] = 'application/json'
    const res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' })
    for (const cookie of res.headers.getSetCookie()) {
      const [pair = '', ...attrs] = cookie.split(';')
      const index = pair.indexOf('=')
      const name = pair.slice(0, index).trim()
      const value = pair.slice(index + 1).trim()
      const expired = attrs.some(a => /max-age=0\b/i.test(a.trim())) || value === ''
      if (expired) this.cookies.delete(name)
      else this.cookies.set(name, value)
    }
    const text = await res.text()
    let json: ApiBody = {}
    try { json = text ? JSON.parse(text) as ApiBody : {} } catch { json = { message: text } }
    return { status: res.status, json, headers: res.headers }
  }

  get = (path: string) => this.call('GET', path)
  post = (path: string, body: unknown = {}) => this.call('POST', path, body)
  del = (path: string) => this.call('DELETE', path)

  clone() {
    const copy = new Client()
    copy.cookies = new Map(this.cookies)
    return copy
  }
}

// ---------- 2FA helpers (a code is single-use, so track the last step per user) ----------

const secrets = new Map<string, string>()
const lastStep = new Map<string, number>()

const nextCode = async (username: string) => {
  const secret = secrets.get(username)
  assert.ok(secret, `no TOTP secret for ${username}`)
  const used = lastStep.get(username) ?? 0
  for (;;) {
    const now = Math.floor(Date.now() / 30_000)
    const step = Math.max(now, used + 1) // never reuse a step (server rejects replays)
    if (step <= now + 1) { // server accepts one step of drift ahead
      lastStep.set(username, step)
      return { code: await totpAt(secret, step), step }
    }
    await new Promise(resolve => setTimeout(resolve, 30_000 - (Date.now() % 30_000) + 200))
  }
}

const passwordStep = (client: Client, username: string, password: string) =>
  client.post('/api/auth/login', { username, password, token: TURNSTILE_TOKEN })

/** Full login for a D1 user (enrols 2FA on first login). */
const login = async (username: string, password: string) => {
  const client = new Client()
  const res = await passwordStep(client, username, password)
  assert.equal(res.status, 200, `password step for ${username}: ${JSON.stringify(res.json)}`)
  if (res.json.step === 'setup' && res.json.secret) {
    secrets.set(username, res.json.secret)
    lastStep.delete(username)
  }
  const { code } = await nextCode(username)
  const verify = await client.post('/api/auth/2fa', { code })
  assert.equal(verify.status, 200, `2fa for ${username}: ${JSON.stringify(verify.json)}`)
  return client
}

const loginEnvAdmin = async () => {
  const client = new Client()
  const res = await passwordStep(client, ENV_ADMIN.username, ENV_ADMIN.password)
  assert.equal(res.status, 200)
  assert.equal(res.json.step, 'done')
  return client
}

const draw = async (client: Client, lottery = 'lao') => {
  const res = await client.get(`/api/draw/${lottery}`)
  assert.equal(res.status, 200)
  return res.json as unknown as { version: number, draw: { bets: { id: string, number: string, createdBy?: string }[], closed: boolean, settings: Record<string, unknown> } }
}

const command = async (client: Client, cmd: unknown, lottery = 'lao') => {
  const { version } = await draw(client, lottery)
  return client.post(`/api/draw/${lottery}/commands`, { version, command: cmd })
}

const thaiBet = (id: string, type: string, number: string, amount = 10) =>
  ({ id, type, number, amount, customer: 'เอ', createdAt: Date.now() })

const bet = (id: string, number: string, top = 20, bottom = 10, extra: Record<string, unknown> = {}) =>
  ({ id, number, topAmount: top, bottomAmount: bottom, customer: 'พี่เอ', createdAt: Date.now(), ...extra })
const addBets = (...rows: unknown[]) => ({ type: 'patch', patch: { bets: { add: rows, remove: [] } } })

// ---------- server lifecycle ----------

const wrangler = (args: string[]) => execFileSync('pnpm', ['exec', 'wrangler', ...args], { cwd: ROOT, stdio: 'pipe', env: { ...process.env, CI: '1' } })

before(async () => {
  persistDir = mkdtempSync(join(tmpdir(), 'lotto-e2e-'))
  wrangler(['d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', persistDir])
  server = spawn('pnpm', [
    'exec', 'wrangler', 'dev', '--ip', '127.0.0.1', '--port', String(PORT), '--persist-to', persistDir,
    '--var', `NUXT_APP_SECRET:${crypto.randomUUID()}${crypto.randomUUID()}`,
    '--var', 'NUXT_TURNSTILE_SECRET_KEY:1x0000000000000000000000000000000AA',
    '--var', 'NUXT_PUBLIC_TURNSTILE_SITE_KEY:1x00000000000000000000AA',
    '--var', `NUXT_ADMIN_USERNAME:${ENV_ADMIN.username}`,
    '--var', `NUXT_ADMIN_PASSWORD:${ENV_ADMIN.password}`
  ], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, CI: '1' }, detached: true })
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(BASE + '/api/draw/lao')).status === 401) return
    } catch { /* not up yet */ }
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  throw new Error('wrangler dev did not start')
}, { timeout: 120_000 })

after(() => {
  if (server?.pid) {
    try { process.kill(-server.pid) } catch { server.kill() }
  }
  if (persistDir) rmSync(persistDir, { recursive: true, force: true })
})

// ---------- tests ----------

describe('lotto-luo API (production build on workerd)', { concurrency: false }, () => {
  let root: Client
  let alice: Client
  const alicePass = { temp: 'alice-temp-pass1', own: 'alice-own-pass-2' }

  test('security headers on pages and API', async () => {
    for (const path of ['/login', '/api/draw/lao']) {
      const res = await fetch(BASE + path)
      assert.equal(res.headers.get('x-frame-options'), 'DENY', path)
      assert.match(res.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/, path)
      assert.equal(res.headers.get('x-content-type-options'), 'nosniff', path)
    }
  })

  test('anonymous requests are rejected', async () => {
    const anon = new Client()
    for (const path of ['/api/draw/lao', '/api/history', '/api/users', '/api/activity']) {
      assert.equal((await anon.get(path)).status, 401, path)
    }
    assert.equal((await anon.post('/api/draw/lao/commands', { version: 0, command: { type: 'reset' } })).status, 401)
    assert.equal((await anon.post('/api/auth/2fa', { code: '123456' })).status, 401)
  })

  test('login validates input and credentials', async () => {
    const c = new Client()
    assert.equal((await c.post('/api/auth/login', { username: 'root' })).status, 400)
    assert.equal((await c.post('/api/auth/login', { username: 'root', password: 'x', token: '' })).status, 400)
    assert.equal((await passwordStep(c, 'root', 'wrong')).status, 401)
    assert.equal((await passwordStep(c, 'nobody', 'whatever-password')).status, 401)
  })

  test('env admin logs in without 2FA and the session expires in 12h', async () => {
    const c = new Client()
    const res = await passwordStep(c, 'ROOT', ENV_ADMIN.password) // username is case-insensitive
    assert.equal(res.json.step, 'done')
    const cookie = res.headers.getSetCookie().join('\n')
    assert.match(cookie, /Max-Age=43200/i)
    assert.match(cookie, /HttpOnly/i)
    assert.match(cookie, /SameSite=Lax/i)
    root = c
    const session = await root.get('/api/_auth/session')
    assert.equal(session.json.user?.role, 'admin')
    assert.equal(session.json.secure, undefined, 'secure session data must not reach the browser')
    assert.match((await root.get('/api/draw/lao')).headers.get('cache-control') ?? '', /no-store/, 'API data is never cached')
  })

  test('admin creates users with validation', async () => {
    assert.equal((await root.post('/api/users', { username: 'alice', password: alicePass.temp, role: 'user' })).status, 200)
    assert.equal((await root.post('/api/users', { username: 'bob', password: 'bob-temp-pass-1', role: 'admin' })).status, 200)
    assert.equal((await root.post('/api/users', { username: 'ALICE', password: 'another-pass-1', role: 'user' })).status, 409)
    assert.equal((await root.post('/api/users', { username: 'Root', password: 'another-pass-1', role: 'user' })).status, 409)
    assert.equal((await root.post('/api/users', { username: 'bad name!', password: 'another-pass-1', role: 'user' })).status, 400)
    assert.equal((await root.post('/api/users', { username: 'eve', password: 'short', role: 'user' })).status, 400)
    assert.equal((await root.post('/api/users', { username: 'eve', password: 'long-enough-1', role: 'superadmin' })).status, 400)
    const list = (await root.get('/api/users')).json as unknown as { username: string, mustChangePassword: boolean, totpEnabled: boolean }[]
    assert.deepEqual(list.map(u => [u.username, u.mustChangePassword, u.totpEnabled]), [['alice', true, false], ['bob', true, false]])
  })

  test('first login: 2FA enrolment, pending session isolation, wrong code', async () => {
    const c = new Client()
    const res = await passwordStep(c, 'alice', alicePass.temp)
    assert.equal(res.json.step, 'setup')
    assert.match(res.json.uri ?? '', /^otpauth:\/\/totp\//)
    secrets.set('alice', res.json.secret ?? '')
    // password alone grants nothing
    assert.equal((await c.get('/api/draw/lao')).status, 401)
    assert.equal((await c.get('/api/_auth/session')).json.user, undefined)
    assert.equal((await c.post('/api/auth/2fa', { code: '000000' })).status, 400)
    assert.equal((await c.post('/api/auth/2fa', { code: 'abc' })).status, 400)
    const { code } = await nextCode('alice')
    const ok = await c.post('/api/auth/2fa', { code })
    assert.equal(ok.status, 200)
    assert.equal(ok.json.mustChangePassword, true)
    alice = c
  })

  test('admin-chosen password must be changed before anything else', async () => {
    assert.equal((await alice.get('/api/draw/lao')).status, 403)
    assert.equal((await alice.get('/api/history')).status, 403)
    assert.equal((await alice.get('/api/_auth/session')).json.user?.mustChangePassword, true)
    assert.equal((await alice.post('/api/me/password', { currentPassword: 'wrong', newPassword: alicePass.own })).status, 400)
    assert.equal((await alice.post('/api/me/password', { currentPassword: alicePass.temp, newPassword: alicePass.temp })).status, 400)
    assert.equal((await alice.post('/api/me/password', { currentPassword: alicePass.temp, newPassword: 'short' })).status, 400)
    assert.equal((await alice.post('/api/me/password', { currentPassword: alicePass.temp, newPassword: alicePass.own })).status, 200)
    assert.equal((await alice.get('/api/draw/lao')).status, 200, 'session re-issued after the change')
    assert.equal((await alice.get('/api/_auth/session')).json.user?.mustChangePassword, undefined)
  })

  test('a TOTP code cannot be replayed', async () => {
    const c = new Client()
    assert.equal((await passwordStep(c, 'alice', alicePass.own)).json.step, 'verify')
    const step = lastStep.get('alice')!
    const reused = await totpAt(secrets.get('alice')!, step)
    assert.equal((await c.post('/api/auth/2fa', { code: reused })).status, 400)
    const { code } = await nextCode('alice')
    assert.equal((await c.post('/api/auth/2fa', { code })).status, 200)
  })

  test('changing the password signs out other sessions', async () => {
    const other = await login('alice', alicePass.own)
    assert.equal((await other.get('/api/draw/lao')).status, 200)
    assert.equal((await alice.post('/api/me/password', { currentPassword: alicePass.own, newPassword: 'alice-third-pass' })).status, 200)
    alicePass.own = 'alice-third-pass'
    assert.equal((await alice.get('/api/draw/lao')).status, 200, 'the changing session stays signed in')
    assert.equal((await other.get('/api/draw/lao')).status, 401, 'other session revoked')
    assert.equal((await other.get('/api/_auth/session')).json.user, undefined, 'revoked cookie is cleared')
  })

  test('users cannot use admin powers', async () => {
    assert.equal((await alice.get('/api/users')).status, 403)
    assert.equal((await alice.post('/api/users', { username: 'mallory', password: 'mallory-pass-1', role: 'admin' })).status, 403)
    assert.equal((await alice.get('/api/activity')).status, 403)
    assert.equal((await alice.post('/api/users/1/reset-2fa')).status, 403)
    assert.equal((await alice.post('/api/users/1/reset-password', { password: 'hijack-pass-1' })).status, 403)
    assert.equal((await alice.del('/api/users/2')).status, 403)
    assert.equal((await command(alice, { type: 'reset' })).status, 403)
    const { draw: current } = await draw(alice)
    assert.equal((await command(alice, { type: 'patch', patch: { settings: { ...current.settings, rateTop: 1 } } })).status, 403)
    assert.equal((await command(alice, { type: 'patch', patch: { closed: true } })).status, 403)
  })

  test('bets: server stamps createdBy and validates input', async () => {
    const res = await command(alice, addBets(bet('e2e-1', '12', 20, 20, { createdBy: 'root' }), bet('e2e-2', '34', 50, 50)))
    assert.equal(res.status, 200)
    assert.deepEqual(res.json.draw?.bets.map(b => b.createdBy), ['alice', 'alice'])
    for (const invalid of [bet('x1', '123'), bet('x2', '12', -1), bet('x3', '12', 2e9), bet('x4', '12', 0, 0), { ...bet('x5', '12'), topAmount: '20' }, bet('bad id!', '12')]) {
      assert.equal((await command(alice, addBets(invalid))).status, 400, JSON.stringify(invalid))
    }
    assert.equal((await command(alice, addBets(bet('e2e-1', '56')))).status, 400, 'duplicate id')
    assert.equal((await command(alice, { type: 'patch', patch: { unknownField: 1 } })).status, 400)
    assert.equal((await command(alice, { type: 'nope' })).status, 400)
    assert.equal((await alice.post('/api/draw/lao/commands', { version: 0, command: { type: 'patch', patch: { drawName: 'x' } } })).status, 409)
    assert.equal((await alice.post('/api/draw/lao/commands', { version: 'x', command: {} })).status, 400)
  })

  test('closed draw blocks bet edits but allows results', async () => {
    assert.equal((await command(root, { type: 'patch', patch: { closed: true } })).status, 200)
    assert.equal((await command(alice, addBets(bet('e2e-3', '56')))).status, 400)
    assert.equal((await command(alice, { type: 'patch', patch: { bets: { add: [], remove: ['e2e-1'] } } })).status, 400)
    assert.equal((await command(alice, { type: 'patch', patch: { result4: '1234', winTop: '34', winBottom: '12' } })).status, 200)
    assert.equal((await command(root, { type: 'patch', patch: { closed: false } })).status, 200)
  })

  test('reset archives the draw into history with correct totals', async () => {
    assert.equal((await command(root, { type: 'reset' })).status, 200)
    const current = await draw(alice)
    assert.equal(current.draw.bets.length, 0)
    const history = (await alice.get('/api/history')).json as unknown as { id: number, betCount: number, gross: number, payout: number, netProfit: number, winTop: string, closedBy: string }[]
    assert.equal(history.length, 1)
    const [h] = history
    // 12=20×20, 34=50×50, rate 90, no discount; top 34 → 50×90, bottom 12 → 20×90
    assert.deepEqual([h!.betCount, h!.gross, h!.payout, h!.netProfit, h!.winTop, h!.closedBy], [2, 140, 6300, 140 - 6300, '34', 'root'])
    const detail = await alice.get(`/api/history/${h!.id}`)
    assert.equal(detail.json.draw?.bets.length, 2)
    assert.equal((await alice.get('/api/history/999999')).status, 404)
    assert.equal((await alice.del(`/api/history/${h!.id}`)).status, 403)
    assert.equal((await root.del(`/api/history/${h!.id}`)).status, 200)
    assert.equal(((await alice.get('/api/history')).json as unknown as unknown[]).length, 0)
  })

  test('thai draw is independent from lao and follows Thai rules', async () => {
    const empty = await draw(alice, 'thai')
    assert.equal(empty.draw.bets.length, 0)
    assert.equal((await alice.get('/api/draw/mega')).status, 404)
    assert.equal((await alice.post('/api/draw/mega/commands', { version: 0, command: { type: 'reset' } })).status, 404)

    const laoBefore = (await draw(alice)).draw.bets.length
    const rows = [
      thaiBet('t1', 'top3', '123'), thaiBet('t2', 'tod3', '321'), thaiBet('t3', 'top2', '23'),
      thaiBet('t4', 'bottom2', '45'), thaiBet('t5', 'front3', '555'), thaiBet('t6', 'back3', '777')
    ]
    const added = await command(alice, addBets(...rows), 'thai')
    assert.equal(added.status, 200)
    assert.deepEqual(added.json.draw?.bets.map(b => b.createdBy), Array(6).fill('alice'))
    assert.equal((await draw(alice)).draw.bets.length, laoBefore, 'lao draw untouched')
    assert.equal((await command(alice, addBets(thaiBet('t7', 'top3', '12')), 'thai')).status, 400)
    assert.equal((await command(alice, addBets(thaiBet('t8', 'bottom2', '123')), 'thai')).status, 400)
    assert.equal((await command(alice, addBets(thaiBet('t9', 'top4', '123')), 'thai')).status, 400)

    assert.equal((await command(alice, { type: 'reset' }, 'thai')).status, 403)
    assert.equal((await command(alice, { type: 'patch', patch: { closed: true } }, 'thai')).status, 403)

    assert.equal((await command(root, { type: 'patch', patch: { closed: true } }, 'thai')).status, 200)
    assert.equal((await command(alice, addBets(thaiBet('t10', 'top3', '999')), 'thai')).status, 400, 'thai closed')
    assert.equal((await command(alice, addBets(bet('lao-open', '12')))).status, 200, 'lao still open')
    const results = { first: '987123', front3: ['555', '111'], back3: ['000', '777'], bottom2: '45' }
    assert.equal((await command(alice, { type: 'patch', patch: { results } }, 'thai')).status, 200)

    assert.equal((await command(root, { type: 'reset' }, 'thai')).status, 200)
    const history = (await alice.get('/api/history?lottery=thai')).json as unknown as { lottery: string, gross: number, payout: number, netProfit: number, winTop: string, winBottom: string }[]
    assert.equal(history.length, 1)
    // 3 ตัวบน 9000 + โต๊ด 1500 + 2 ตัวบน 900 + 2 ตัวล่าง 900 + หน้า 4500 + ท้าย 4500
    assert.deepEqual([history[0]!.lottery, history[0]!.gross, history[0]!.payout, history[0]!.netProfit, history[0]!.winTop, history[0]!.winBottom], ['thai', 60, 21300, 60 - 21300, '123', '45'])
    const laoHistory = (await alice.get('/api/history?lottery=lao')).json as unknown as unknown[]
    assert.ok(laoHistory.every(h => (h as { lottery: string }).lottery === 'lao'))
    const log = (await root.get('/api/activity?limit=50')).json as unknown as { action: string, lottery: string | null, username: string }[]
    assert.ok(log.some(r => r.action === 'bet.add' && r.lottery === 'thai' && r.username === 'alice'))
    assert.ok(log.some(r => r.action === 'draw.reset' && r.lottery === 'thai'))
    assert.ok(log.some(r => r.action === 'auth.login' && r.lottery === null))
  })

  test('thai tod rule is configurable by admins', async () => {
    const current = (await draw(root, 'thai')).draw as unknown as { settings: Record<string, unknown> }
    const exactOff = { ...current.settings, todIncludesExact: false }
    assert.equal((await command(alice, { type: 'patch', patch: { settings: exactOff } }, 'thai')).status, 403)
    assert.equal((await command(root, { type: 'patch', patch: { settings: exactOff } }, 'thai')).status, 200)
    assert.equal((await command(alice, addBets(thaiBet('tod-exact', 'tod3', '123')), 'thai')).status, 200)
    const results = { first: '000123', front3: ['', ''], back3: ['', ''], bottom2: '' }
    assert.equal((await command(alice, { type: 'patch', patch: { results } }, 'thai')).status, 200)
    assert.equal((await command(root, { type: 'reset' }, 'thai')).status, 200)
    const [latest] = (await alice.get('/api/history?lottery=thai')).json as unknown as { payout: number, netProfit: number }[]
    assert.deepEqual([latest!.payout, latest!.netProfit], [0, 10], 'exact match does not pay tod when excluded')
    const after = (await draw(root, 'thai')).draw as unknown as { settings: { todIncludesExact: boolean } }
    assert.equal(after.settings.todIncludesExact, false, 'rule survives the reset')
    const log = (await root.get('/api/activity?limit=20')).json as unknown as { action: string, detail: string }[]
    assert.ok(log.some(r => r.action === 'settings' && r.detail.includes('โต๊ดนับตรงตัว: นับ → ไม่นับ')))
  })

  test('activity log records who did what', async () => {
    const log = (await root.get('/api/activity?limit=200')).json as unknown as { username: string, action: string, detail: string }[]
    const has = (username: string, action: string) => log.some(r => r.username === username && r.action === action)
    for (const [user, action] of [
      ['root', 'auth.login'], ['root', 'user.create'], ['alice', 'auth.login'], ['alice', 'password.change'],
      ['alice', 'bet.add'], ['root', 'draw.close'], ['root', 'draw.open'], ['alice', 'result'], ['root', 'draw.reset'], ['root', 'history.delete']
    ] as const) assert.ok(has(user, action), `${user} ${action}`)
    assert.ok(!log.some(r => r.action === 'bet.add' && r.username !== 'alice'))
    const page = (await root.get('/api/activity?limit=2')).json as unknown as { id: number }[]
    assert.equal(page.length, 2)
  })

  test('admin reset of 2FA revokes sessions and forces re-enrolment', async () => {
    const users = (await root.get('/api/users')).json as unknown as { id: number, username: string }[]
    const aliceId = users.find(u => u.username === 'alice')!.id
    assert.equal((await root.post(`/api/users/${aliceId}/reset-2fa`)).status, 200)
    assert.equal((await alice.get('/api/draw/lao')).status, 401)
    const c = new Client()
    assert.equal((await passwordStep(c, 'alice', alicePass.own)).json.step, 'setup')
  })

  test('admin password reset revokes sessions and forces a change', async () => {
    alice = await login('alice', alicePass.own) // re-enrol after the 2FA reset
    const users = (await root.get('/api/users')).json as unknown as { id: number, username: string }[]
    const aliceId = users.find(u => u.username === 'alice')!.id
    assert.equal((await root.post(`/api/users/${aliceId}/reset-password`, { password: 'short' })).status, 400)
    assert.equal((await root.post(`/api/users/${aliceId}/reset-password`, { password: 'temp-from-admin-1' })).status, 200)
    assert.equal((await alice.get('/api/draw/lao')).status, 401)
    assert.equal((await passwordStep(new Client(), 'alice', alicePass.own)).status, 401, 'old password no longer works')
    alice = await login('alice', 'temp-from-admin-1')
    assert.equal((await alice.get('/api/draw/lao')).status, 403, 'must change password again')
  })

  test('2FA brute force forces a fresh password round', async () => {
    const c = new Client()
    const first = await passwordStep(c, 'bob', 'bob-temp-pass-1')
    secrets.set('bob', first.json.secret ?? '')
    const results: number[] = []
    for (let i = 0; i < 5; i++) results.push((await c.post('/api/auth/2fa', { code: '999999' })).status)
    assert.deepEqual(results, [400, 400, 400, 400, 401])
    const { code } = await nextCode('bob')
    assert.equal((await c.post('/api/auth/2fa', { code })).status, 401, 'pending session gone')
  })

  test('deleting a user ends their session immediately', async () => {
    const bob = await login('bob', 'bob-temp-pass-1')
    assert.equal((await bob.post('/api/me/password', { currentPassword: 'bob-temp-pass-1', newPassword: 'bob-own-pass-22' })).status, 200)
    assert.equal((await bob.get('/api/users')).status, 200, 'bob is an admin')
    const users = (await root.get('/api/users')).json as unknown as { id: number, username: string }[]
    const bobId = users.find(u => u.username === 'bob')!.id
    assert.equal((await bob.del(`/api/users/${bobId}`)).status, 400, 'cannot delete yourself')
    const stolen = bob.clone()
    assert.equal((await root.del(`/api/users/${bobId}`)).status, 200)
    assert.equal((await stolen.get('/api/users')).status, 401, 'deleted admin cannot keep using a copied cookie')
    assert.equal((await stolen.post('/api/users', { username: 'backdoor', password: 'backdoor-pass-1', role: 'admin' })).status, 401)
  })

  test('env admin cannot change password via API, logout clears the session', async () => {
    assert.equal((await root.post('/api/me/password', { currentPassword: ENV_ADMIN.password, newPassword: 'new-root-pass-1' })).status, 400)
    assert.equal((await root.del('/api/users/0')).status, 400)
    const fresh = await loginEnvAdmin()
    assert.equal((await fresh.del('/api/_auth/session')).status, 200)
    assert.equal((await fresh.get('/api/draw/lao')).status, 401)
  })
})
