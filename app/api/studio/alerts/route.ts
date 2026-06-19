import { NextResponse } from 'next/server'
import {
  evaluateAndTriggerAlerts,
  getAlerts,
  acknowledgeAlert,
  updateAlertRule,
} from '@/lib/studio/alerts'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'

export async function GET(request: Request) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  const state = await getAlerts()
  return NextResponse.json({ ok: true, state })
}

export async function POST(request: Request) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  const body = await request.json().catch(() => null) as {
    action?: 'evaluate' | 'acknowledge' | 'toggle_rule'
    alertId?: string
    ruleId?: string
    enabled?: boolean
  } | null

  if (!body?.action) {
    return NextResponse.json({ ok: false, message: 'action is required' }, { status: 400 })
  }

  if (body.action === 'evaluate') {
    const result = await evaluateAndTriggerAlerts()
    return NextResponse.json({ ok: true, result })
  }

  if (body.action === 'acknowledge' && body.alertId) {
    const success = await acknowledgeAlert(body.alertId)
    if (success) {
      return NextResponse.json({ ok: true })
    }
    return NextResponse.json({ ok: false, message: 'Alert not found' }, { status: 404 })
  }

  if (body.action === 'toggle_rule' && body.ruleId && body.enabled !== undefined) {
    const success = await updateAlertRule(body.ruleId, { enabled: body.enabled })
    if (success) {
      return NextResponse.json({ ok: true })
    }
    return NextResponse.json({ ok: false, message: 'Rule not found' }, { status: 404 })
  }

  return NextResponse.json({ ok: false, message: 'Invalid action or missing parameters' }, { status: 400 })
}
