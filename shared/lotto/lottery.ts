export const LOTTERIES = ['lao', 'thai'] as const
export type Lottery = typeof LOTTERIES[number]

export const LOTTERY_LABELS: Record<Lottery, string> = { lao: 'หวยลาว', thai: 'หวยไทย' }
export const LOTTERY_FLAGS: Record<Lottery, string> = { lao: '🇱🇦', thai: '🇹🇭' }

export const isLottery = (value: unknown): value is Lottery => typeof value === 'string' && (LOTTERIES as readonly string[]).includes(value)
