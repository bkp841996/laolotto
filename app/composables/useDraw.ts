import * as Engine from '#shared/lotto/engine'
import { initialDraw, type Draw } from '#shared/lotto/state'
import { createPersistence } from '~/lib/persistence'

interface DrawStatus {
  message: string
  error: boolean
}

let persistence: ReturnType<typeof createPersistence> | undefined

const createDrawStore = () => {
  const draw = useState<Draw>('draw', () => initialDraw())
  const status = useState<DrawStatus>('draw-status', () => ({ message: '', error: false }))

  // Derived views are shared by every component (one calculation per change).
  const scope = effectScope(true)
  const derived = scope.run(() => {
    const book = computed(() => Engine.calculateBook(draw.value.bets, draw.value.settings, draw.value.layoffs))
    return {
      book,
      plan: computed(() => Engine.computeAutoCutPlan(draw.value.bets, draw.value.settings, draw.value.layoffs)),
      settlement: computed(() => Engine.settleDraw(book.value, draw.value.winTop, draw.value.winBottom, draw.value.bets)),
      slip: computed(() => Engine.formatLayoffSlip(draw.value.layoffs))
    }
  })!

  /** Persist the current draw. `afterSave` runs only once the server accepted it. */
  const save = (afterSave?: () => void, reset = false) => persistence?.save(afterSave, reset)
  const refresh = () => persistence?.refresh()

  return { draw, status, ...derived, save, refresh }
}

let store: ReturnType<typeof createDrawStore> | undefined

export const useDraw = () => (store ??= createDrawStore())

/** Starts loading/saving the draw; call once from the dashboard page. Returns a disposer. */
export const startDrawSync = () => {
  const { draw, status } = useDraw()
  const controller = new AbortController()
  const setStatus = (message: string, error = false) => {
    status.value = { message, error }
  }
  persistence = createPersistence({ state: draw.value, signal: controller.signal, status: setStatus, apply: () => {} })

  const refreshVisible = () => {
    if (!document.hidden) void persistence?.refresh()
  }
  window.addEventListener('focus', refreshVisible, { signal: controller.signal })
  document.addEventListener('visibilitychange', refreshVisible, { signal: controller.signal })
  setStatus('กำลังโหลดข้อมูลงวด…')
  void persistence.refresh()

  return () => {
    controller.abort()
    persistence = undefined
  }
}
