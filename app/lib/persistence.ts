import { drawPatch, type Draw, type DrawResponse } from '#shared/lotto/state'

export interface DashboardOptions {
  status: (message: string, error?: boolean) => void
}

interface PersistenceOptions extends DashboardOptions {
  state: Draw
  signal: AbortSignal
  apply: () => void
}

class RequestError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

// JSON clone: structuredClone throws on Vue reactive proxies, and Draw is plain JSON.
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

// RequestError messages are already user-facing; anything else (e.g. fetch's
// "TypeError: Failed to fetch" when the server is unreachable) gets a friendly message.
const errorMessage = (error: unknown) => error instanceof RequestError
  ? error.message
  : 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ตรวจสอบอินเทอร์เน็ตหรือรอสักครู่แล้วกด "โหลดล่าสุด"'

export const createPersistence = ({ state, signal, status, apply }: PersistenceOptions) => {
  let version: number | null = null
  let saved: Draw = clone(state)
  let queued = saved
  let generation = 0
  let saving = 0
  let loading = false
  let writes = Promise.resolve()

  const request = async (path = '', options: RequestInit = {}): Promise<DrawResponse> => {
    const response = await fetch('/api/draw' + path, { ...options, cache: 'no-store', signal })
    if (!response.ok) {
      if (response.status === 401) void navigateTo('/login')
      const details = await response.json().catch(() => ({}))
      const message = response.status === 401
        ? 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่'
        : typeof details.message === 'string' && (response.status === 400 || response.status === 403)
          ? details.message
          : 'โหลดหรือบันทึกข้อมูลงวดไม่สำเร็จ'
      throw new RequestError(message, response.status)
    }
    return response.json()
  }

  const accept = (response: DrawResponse) => {
    version = response.version
    saved = response.draw
  }

  // The server stamps `createdBy` on rows it accepted; copy it onto the local rows
  // without replacing local edits made while the request was in flight.
  const copyStamps = () => {
    for (const key of ['bets', 'layoffs'] as const) {
      const stamps = new Map(saved[key].map(row => [row.id, row.createdBy]))
      for (const row of state[key]) {
        if (!row.createdBy && stamps.get(row.id)) row.createdBy = stamps.get(row.id)
      }
    }
  }

  const restore = () => {
    queued = saved
    Object.assign(state, clone(saved))
    apply()
  }

  const refresh = async () => {
    if (saving || loading || signal.aborted) return
    loading = true
    const originalVersion = version
    try {
      const latest = await request()
      if (saving || version !== originalVersion) return
      if (!saving && latest.version !== version) {
        accept(latest)
        restore()
      }
      status('')
    } catch (error) {
      if (!signal.aborted) status(errorMessage(error), true)
    } finally {
      loading = false
    }
  }

  const save = (afterSave?: () => void, reset = false) => {
    if (version === null) {
      restore()
      status('ยังเชื่อมต่อข้อมูลงวดไม่ได้ กรุณาลองโหลดใหม่', true)
      return
    }
    const snapshot = clone(state)
    const patch = drawPatch(queued, snapshot)
    if (!reset && !Object.keys(patch).length) return
    const command = reset ? { type: 'reset' } : { type: 'patch', patch }
    queued = snapshot
    const ticket = generation
    saving++
    status('กำลังบันทึก…')
    writes = writes.then(async () => {
      if (ticket !== generation || signal.aborted) return
      try {
        accept(await request('/commands', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ version, command })
        }))
        copyStamps()
        afterSave?.()
        if (saving === 1) status('')
      } catch (error) {
        if (signal.aborted) return
        generation++
        let message = errorMessage(error)
        if (error instanceof RequestError && error.status === 409) {
          try {
            accept(await request())
            message = 'มีสมาชิกแก้ไขงวดนี้แล้ว ระบบโหลดข้อมูลล่าสุด กรุณาตรวจสอบและบันทึกอีกครั้ง'
          } catch {
            version = null
            message = 'มีสมาชิกแก้ไขงวดนี้ กรุณาโหลดข้อมูลล่าสุดก่อนบันทึกอีกครั้ง'
          }
        }
        restore()
        status(message, true)
      }
    }).finally(() => { saving-- })
  }

  return { refresh, save }
}
