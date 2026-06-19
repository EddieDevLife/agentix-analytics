import { NextRequest, NextResponse } from 'next/server'
import { readEvents, getDatabricksStats, sendPulseEventToRemote } from '@/lib/pulse/events'
import type { PulseEvent, PulseEventType } from '@/lib/pulse/events'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'
import { AGENTIX_CONTRACT_VERSION } from '@/lib/agentix/contracts'
import { getCorrelationId } from '@/lib/runtime/correlation'

export async function GET(request: NextRequest) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  const action = request.nextUrl.searchParams.get('action')

  // List events
  if (!action || action === 'list') {
    const type = request.nextUrl.searchParams.get('type') as PulseEventType | undefined
    const limit = parseInt(request.nextUrl.searchParams.get('limit') || '50')
    const events = readEvents(type, limit)
    return NextResponse.json({ ok: true, events, total: events.length })
  }

  // Get Databricks stats
  if (action === 'stats') {
    const stats = getDatabricksStats()
    return NextResponse.json({ ok: true, stats })
  }

  return NextResponse.json({ ok: false, error: 'Invalid action.' }, { status: 400 })
}

export async function POST(request: NextRequest) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  const body = await request.json().catch(() => null) as Partial<PulseEvent> | null
  const correlationId = getCorrelationId(request)

  if (!body?.type || !body?.source || !body?.payload) {
    return NextResponse.json(
      { ok: false, error: 'type, source and payload are required.' },
      { status: 400 },
    )
  }

  const event: PulseEvent = {
    schemaVersion: AGENTIX_CONTRACT_VERSION,
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
    type: body.type,
    source: body.source,
    payload: body.payload,
    metadata: body.metadata || { success: true },
    correlationId,
  }

  // Store locally
  const { recordPulseEvent } = await import('@/lib/pulse/events')
  recordPulseEvent(event)

  // Forward to remote Pulse
  sendPulseEventToRemote(event)

  const response = NextResponse.json({ ok: true, event }, { status: 201 })
  response.headers.set('x-agentix-correlation-id', correlationId)
  return response
}
