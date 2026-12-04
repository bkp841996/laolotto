import * as Engine from '#shared/lotto/engine'
import { initialDraw, type Draw } from '#shared/lotto/state'
import { calculateThaiBook, computeThaiAutoCut, formatThaiLayoffSlip, settleThaiDraw } from '#shared/lotto/thai/engine'
import { initialThaiDraw, type ThaiDraw } from '#shared/lotto/thai/state'
import { LOTTERIES, type Lottery } from '#shared/lotto/lottery'
import { createPersistence } from '~/lib/persistence'

export interface DrawStatus {
  message: string
  error: boolean
}

type Persistence = { save: (afterSave?: () => void, reset?: boolean) => void, refresh: () => Promise<void> }
const persistences: Partial<Record<Lottery, Persistence>> = {}

const actions = (lottery: Lottery) => ({
  /** Persist the current draw. `afterSave` runs only once the server accepted it. */
  save: (afterSave?: () => void, reset = false) => persistences[lottery]?.save(afterSave, reset),
  refresh: () => persistences[lottery]?.refresh()
})

const createLaoStore = () => {
  const draw = useState<Draw>('draw-lao', () => initialDraw())
  const status = useState<DrawStatus>('draw-status-lao', () => ({ message: '', error: false }))
  // Derived views are shared by every component (one calculation per change).
  const derived = effectScope(true).run(() => {
    const book = computed(() => Engine.calculateBook(draw.value.bets, draw.value.settings, draw.value.layoffs))
    return {
      book,
      plan: computed(() => Engine.computeAutoCutPlan(draw.value.bets, draw.value.settings, draw.value.layoffs)),
      settlement: computed(() => Engine.settleDraw(book.value, draw.value.winTop, draw.value.winBottom, draw.value.bets)),
      slip: computed(() => Engine.formatLayoffSlip(draw.value.layoffs))
    }
  })!
  return { draw, status, ...derived, ...actions('lao') }
}

const createThaiStore = () => {
  const draw = useState<ThaiDraw>('draw-thai', () => initialThaiDraw())
  const status = useState<DrawStatus>('draw-status-thai', () => ({ message: '', error: false }))
  const derived = effectScope(true).run(() => ({
    book: computed(() => calculateThaiBook(draw.value.bets, draw.value.settings, draw.value.layoffs)),
    plan: computed(() => computeThaiAutoCut(draw.value.bets, draw.value.settings, draw.value.layoffs)),
    settlement: computed(() => settleThaiDraw(draw.value)),
    slip: computed(() => formatThaiLayoffSlip(draw.value.layoffs))
  }))!
  return { draw, status, ...derived, ...actions('thai') }
}

let laoStore: ReturnType<typeof createLaoStore> | undefined
let thaiStore: ReturnType<typeof createThaiStore> | undefined

/** Lao 2-digit draw. */
export const useDraw = () => (laoStore ??= createLaoStore())
/** Thai 3+2-digit draw. */
export const useThaiDraw = () => (thaiStore ??= createThaiStore())

export const useDrawStatus = (lottery: Lottery) => (lottery === 'thai' ? useThaiDraw() : useDraw()).status

/** Starts loading/saving both lotteries; call once from the dashboard layout. Returns a disposer. */
export const startDrawSync = () => {
  const controller = new AbortController()
  for (const lottery of LOTTERIES) {
    const store = lottery === 'thai' ? useThaiDraw() : useDraw()
    const setStatus = (message: string, error = false) => {
      store.status.value = { message, error }
    }
    const persistence = lottery === 'thai'
      ? createPersistence({ state: useThaiDraw().draw.value, endpoint: '/api/draw/thai', signal: controller.signal, status: setStatus, apply: () => {} })
      : createPersistence({ state: useDraw().draw.value, endpoint: '/api/draw/lao', signal: controller.signal, status: setStatus, apply: () => {} })
    persistences[lottery] = persistence
    setStatus('กำลังโหลดข้อมูลงวด…')
    void persistence.refresh()
  }
  const refreshVisible = () => {
    if (document.hidden) return
    for (const lottery of LOTTERIES) void persistences[lottery]?.refresh()
  }
  window.addEventListener('focus', refreshVisible, { signal: controller.signal })
  document.addEventListener('visibilitychange', refreshVisible, { signal: controller.signal })

  return () => {
    controller.abort()
    for (const lottery of LOTTERIES) delete persistences[lottery]
  }
}
