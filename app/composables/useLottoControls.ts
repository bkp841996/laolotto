import type { RiskSort } from '~/lib/draw-view'

export type RiskView = 'table' | 'grid' | 'customers'

export interface LottoControls {
  riskView: RiskView
  riskSort: RiskSort
  onlyActive: boolean
  onlyRisky: boolean
  selectedGridNumber: string | null
}

export const useLottoControls = () => useState<LottoControls>('lotto-controls', () => ({
  riskView: 'table',
  riskSort: 'maxPayout',
  onlyActive: true,
  onlyRisky: false,
  selectedGridNumber: null
}))
