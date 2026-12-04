// Generic client-side diff for any draw shape: scalar/object fields compare as JSON,
// `bets` / `layoffs` become { add, remove } by row id (what applyDrawCommand / applyThaiCommand expect).
export interface PersistedDraw {
  bets: { id: string, createdBy?: string }[]
  layoffs: { id: string, createdBy?: string }[]
}

const COLLECTIONS = ['bets', 'layoffs'] as const

export const diffDraw = <D extends PersistedDraw>(previous: D, next: D) => {
  const patch: Record<string, unknown> = {}
  for (const key of Object.keys(next) as (keyof D & string)[]) {
    if ((COLLECTIONS as readonly string[]).includes(key)) continue
    if (JSON.stringify(previous[key]) !== JSON.stringify(next[key])) patch[key] = next[key]
  }
  for (const key of COLLECTIONS) {
    const before = new Set(previous[key].map(row => row.id))
    const after = new Set(next[key].map(row => row.id))
    const add = next[key].filter(row => !before.has(row.id))
    const remove = previous[key].filter(row => !after.has(row.id)).map(row => row.id)
    if (add.length || remove.length) patch[key] = { add, remove }
  }
  return patch
}
