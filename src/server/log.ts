function scrubSecrets(text: string): string {
  return text
    .replace(/(api-key=)[^&\s]+/gi, '$1***')
    .replace(/(x-cg-[a-z-]+-api-key[:=]\s*)[^\s,;]+/gi, '$1***')
    .replace(/CG-[A-Za-z0-9_-]{8,}/g, 'CG-***')
}

export function logUpstream(entry: {
  endpoint: string
  status: number | string
  ms: number
  cacheHit: boolean
  attempt: number
}): void {
  const safeEndpoint = scrubSecrets(entry.endpoint.split('?')[0])
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      endpoint: safeEndpoint,
      status: entry.status,
      ms: Math.round(entry.ms),
      cacheHit: entry.cacheHit,
      attempt: entry.attempt,
    }),
  )
}

export function logInfo(event: string, meta?: Record<string, string | number | boolean>): void {
  console.log(JSON.stringify({ ts: new Date().toISOString(), event, ...meta }))
}

export function logWarn(event: string, detail?: string): void {
  console.warn(
    JSON.stringify({
      ts: new Date().toISOString(),
      event,
      detail: detail ? scrubSecrets(detail) : undefined,
    }),
  )
}
