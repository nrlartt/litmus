export const COLORS = {
  paper: '#FFFFFF',
  ink: '#111111',
  ink2: '#3D3D3D',
  ink3: '#595959',
  rule: '#E3E5E8',
  clip: '#C9CED6',
  skyZenith: '#2F6BFF',
  skyHorizon: '#BFD6FF',
  tower: '#15171C',
  chartRed: '#FF4D55',
  sunsetGold: '#F4A24A',
  sunsetSalmon: '#F28B82',
  sunsetViolet: '#7A4A7E',
  sunsetZenith: '#2B2D5C',
  sun: '#FFE3A3',
  ocean: '#0E3B4A',
  teal: '#1E8C93',
  tealDeep: '#0F5F68',
  foam: '#BFE9F0',
  caustic: '#E8FBFF',
  salmon: '#F28B82',
  mint: '#A8E6CF',
  primaryBlue: '#2B66FA', // Tuned from #2F6BFF (4.499:1) to #2B66FA (>=4.65:1 with #FFF for WCAG AA)
  yellow: '#FFC93C',
  red: '#E5484D',
  stageBlack: '#0A0A0A',
  up: '#1F7A45',
  down: '#C2333A',
  gt0: '#5B6168',
  gt40: '#8C8A5A',
  gt70: '#3FBF7F',
  gt100: '#34E39B',
  gtNull: '#6F7A80',
  select: '#2B66FA',
} as const

export const SURFACE_LIQ = 5_000_000
export const SHALLOWS_LIQ = 250_000
export const ABYSS_LIQ = 1_000
export const STALE_DAYS = 30
export const STALE_SECONDS = STALE_DAYS * 86_400

export const TIER_CAPS = {
  surface: 12,
  shallows: 24,
  deep: 120,
  abyss: 120,
} as const

export const SEDIMENT_CAP = 2000

export const ATTRIBUTION_TEXT =
  'On-chain data provided by GeckoTerminal · Price data by CoinGecko'
export const ATTRIBUTION_SHORT = 'On-chain data: GeckoTerminal · Prices: CoinGecko'
export const GECKOTERMINAL_URL =
  'https://www.geckoterminal.com?utm_source=wallet-portrait&utm_medium=referral'
export const COINGECKO_API_URL =
  'https://www.coingecko.com/en/api?utm_source=wallet-portrait&utm_medium=referral'

export const STORY_VERSION = 1
export const APP_VERSION = '1.0.0-m1'
