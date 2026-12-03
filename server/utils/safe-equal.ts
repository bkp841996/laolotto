/**
 * Constant-time string comparison (both sides hashed first, so length leaks nothing).
 * Web Crypto only: works in Node and Cloudflare Workers.
 */
export const safeEqual = async (a: string, b: string): Promise<boolean> => {
  const encoder = new TextEncoder()
  const [x, y] = await Promise.all([a, b].map(value => crypto.subtle.digest('SHA-256', encoder.encode(value))))
  const left = new Uint8Array(x!)
  const right = new Uint8Array(y!)
  let diff = 0
  for (let i = 0; i < left.length; i++) diff |= left[i]! ^ right[i]!
  return diff === 0
}
