'use client'

import { useEffect } from 'react'

export function Toast({
  message,
  onDismiss,
}: {
  message: string | null
  onDismiss: () => void
}) {
  useEffect(() => {
    if (!message) return
    const id = setTimeout(onDismiss, 3200)
    return () => clearTimeout(id)
  }, [message, onDismiss])

  if (!message) return null
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-4 top-4 z-50 rounded-xl border border-white/15 bg-[#16171B] px-4 py-2.5 text-sm text-white shadow-xl"
    >
      {message}
    </div>
  )
}
