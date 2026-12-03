import assert from 'node:assert/strict'
import { test } from 'node:test'
import { base32Decode, base32Encode, generateTotpSecret, totpAt, verifyTotp } from './utils/totp.ts'

// RFC 6238 Appendix B test secret (ASCII "12345678901234567890")
const rfcSecret = base32Encode(new TextEncoder().encode('12345678901234567890'))

test('matches RFC 6238 SHA-1 vectors (8 digits)', async () => {
  assert.equal(await totpAt(rfcSecret, Math.floor(59 / 30), 8), '94287082')
  assert.equal(await totpAt(rfcSecret, Math.floor(1111111109 / 30), 8), '07081804')
  assert.equal(await totpAt(rfcSecret, Math.floor(1234567890 / 30), 8), '89005924')
})

test('verify accepts current and adjacent steps only', async () => {
  const now = 1_700_000_000_000
  const step = Math.floor(now / 30_000)
  assert.equal(await verifyTotp(rfcSecret, await totpAt(rfcSecret, step), now), step)
  assert.equal(await verifyTotp(rfcSecret, await totpAt(rfcSecret, step - 1), now), step - 1)
  assert.equal(await verifyTotp(rfcSecret, await totpAt(rfcSecret, step + 2), now), null)
  assert.equal(await verifyTotp(rfcSecret, '12345', now), null)
})

test('base32 round-trips and secrets are 32 chars', () => {
  const bytes = new Uint8Array([0, 1, 2, 250, 255])
  assert.deepEqual(base32Decode(base32Encode(bytes)), bytes)
  assert.match(generateTotpSecret(), /^[A-Z2-7]{32}$/)
})
