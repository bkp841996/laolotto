import assert from 'node:assert/strict'
import { test } from 'node:test'
import { safeEqual } from './utils/safe-equal.ts'

test('safeEqual matches only identical strings', async () => {
  assert.equal(await safeEqual('s3cret-ยาว', 's3cret-ยาว'), true)
  assert.equal(await safeEqual('s3cret', 's3creT'), false)
  assert.equal(await safeEqual('s3cret', 's3cret '), false)
  assert.equal(await safeEqual('', 'x'), false)
})
