import type { NextConfig } from 'next'

const SOLANA_ACTION_HEADERS = [
  { key: 'Access-Control-Allow-Origin', value: '*' },
  { key: 'Access-Control-Allow-Methods', value: 'GET,POST,PUT,OPTIONS' },
  {
    key: 'Access-Control-Allow-Headers',
    value:
      'Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids',
  },
  { key: 'X-Action-Version', value: '2.2' },
  { key: 'X-Blockchain-Ids', value: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp' },
]

const nextConfig: NextConfig = {
  output: 'standalone',
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  devIndicators: false,
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'coin-images.coingecko.com' },
      { protocol: 'https', hostname: 'assets.geckoterminal.com' },
    ],
  },
  async headers() {
    return [
      {
        source: '/actions.json',
        headers: SOLANA_ACTION_HEADERS,
      },
      {
        source: '/api/actions/:path*',
        headers: SOLANA_ACTION_HEADERS,
      },
      {
        source: '/embed/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: 'frame-ancestors *',
          },
        ],
      },
    ]
  },
}

export default nextConfig
