import { NextResponse } from 'next/server'

const ACTION_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids',
  'X-Action-Version': '2.2',
  'X-Blockchain-Ids': 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
}

export async function GET() {
  return NextResponse.json(
    {
      rules: [
        {
          pathPattern: '/token/*',
          apiPath: '/api/actions/audit/*',
        },
        {
          pathPattern: '/api/actions/**',
          apiPath: '/api/actions/**',
        },
      ],
    },
    { headers: ACTION_HEADERS },
  )
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: ACTION_HEADERS })
}
