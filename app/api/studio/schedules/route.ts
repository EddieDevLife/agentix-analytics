import { NextResponse } from 'next/server'
import { getSchedules, updateSchedule, triggerScheduleNow } from '@/lib/studio/scheduler'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'

export async function GET(request: Request) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  const schedules = await getSchedules()
  return NextResponse.json({ ok: true, schedules })
}

export async function POST(request: Request) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  const body = await request.json().catch(() => null) as {
    id?: string
    cronExpression?: string
    enabled?: boolean
    triggerNow?: boolean
  } | null

  if (!body) {
    return NextResponse.json({ ok: false, message: 'Invalid request body' }, { status: 400 })
  }

  // Trigger now
  if (body.triggerNow && body.id) {
    const result = await triggerScheduleNow(body.id)
    if (result.ok) {
      return NextResponse.json({ ok: true, result })
    }
    return NextResponse.json({ ok: false, result }, { status: 500 })
  }

  // Update schedule
  if (body.id) {
    const updates: { cronExpression?: string; enabled?: boolean } = {}
    if (body.cronExpression !== undefined) updates.cronExpression = body.cronExpression
    if (body.enabled !== undefined) updates.enabled = body.enabled

    try {
      const schedule = await updateSchedule(body.id, updates)
      if (schedule) {
        return NextResponse.json({ ok: true, schedule })
      }
      return NextResponse.json({ ok: false, message: 'Schedule not found' }, { status: 404 })
    } catch (error) {
      return NextResponse.json(
        { ok: false, message: error instanceof Error ? error.message : 'Unknown error' },
        { status: 400 }
      )
    }
  }

  return NextResponse.json({ ok: false, message: 'Missing id parameter' }, { status: 400 })
}
