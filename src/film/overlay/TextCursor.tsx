'use client'

import { COLORS } from '@/src/config/constants'

export interface TextCursorProps {
  tone?: 'light' | 'dark'
  typing?: boolean
  className?: string
}

export function TextCursor({ tone = 'light', typing = false, className = '' }: TextCursorProps) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block align-baseline ${typing ? '' : 'wp-cursor-blink'} ${className}`}
      style={{
        width: '2px',
        height: '1.05em',
        marginLeft: '0.08em',
        backgroundColor: tone === 'light' ? COLORS.primaryBlue : COLORS.paper,
        verticalAlign: '-0.12em',
      }}
    />
  )
}
