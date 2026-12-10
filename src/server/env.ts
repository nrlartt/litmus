import { z } from 'zod'

const EnvSchema = z.object({
  COINGECKO_PLAN: z.enum(['analyst', 'pro', 'demo']).default('analyst'),
  COINGECKO_API_KEY: z.string().optional().default(''),
  COINGECKO_RPM: z.coerce.number().int().min(1).max(2000).default(400),
  COINGECKO_CONCURRENCY: z.coerce.number().int().min(1).max(20).default(6),

  SOLANA_RPC_URL: z.string().url().default('https://api.mainnet-beta.solana.com'),
  SOLANA_RPC_CONCURRENCY: z.coerce.number().int().min(1).max(20).default(4),
  PER_IP_STORY_RPM: z.coerce.number().int().min(1).max(1000).default(30),

  NEXT_PUBLIC_SOLANA_RPC_MAINNET: z.string().url().default('https://api.mainnet-beta.solana.com'),
  NEXT_PUBLIC_SOLANA_RPC_DEVNET: z.string().url().default('https://api.devnet.solana.com'),
  NEXT_PUBLIC_DEFAULT_CLUSTER: z.enum(['devnet', 'mainnet-beta']).default('devnet'),
  NEXT_PUBLIC_SITE_URL: z.string().default('http://localhost:3000'),

  UPSTASH_REDIS_REST_URL: z.string().optional().default(''),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional().default(''),
})

export type AppEnv = z.infer<typeof EnvSchema>

let cachedEnv: AppEnv | null = null

export function getEnv(): AppEnv {
  if (cachedEnv) return cachedEnv
  const parsed = EnvSchema.safeParse(process.env)
  cachedEnv = parsed.success ? parsed.data : EnvSchema.parse({})
  return cachedEnv
}

export function hasCoinGeckoKey(): boolean {
  return getEnv().COINGECKO_API_KEY.trim().length > 0
}
