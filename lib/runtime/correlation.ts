export function getCorrelationId(request?: Request): string {
  const existing = request?.headers.get('x-agentix-correlation-id')?.trim()
  if (existing) return existing
  return crypto.randomUUID()
}

export function withCorrelationHeader(response: Response, correlationId: string): Response {
  response.headers.set('x-agentix-correlation-id', correlationId)
  return response
}
