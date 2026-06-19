import { NextResponse } from 'next/server'
import { importExecutionHistory } from '@/lib/studio/execution-history-importer'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'

export async function GET(request: Request) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  // Just return the last import result without triggering
  return NextResponse.json({
    ok: true,
    message: 'Use POST to trigger the history import.',
  })
}

export async function POST(request: Request) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  const body = await request.json().catch(() => null) as { limitPerJob?: number } | null
  const limitPerJob = body?.limitPerJob || 20

  const result = await importExecutionHistory(limitPerJob)

  if (result.errors.length > 0 && result.totalRunsImported === 0) {
    return NextResponse.json({ ok: false, result }, { status: 500 })
  }

  return NextResponse.json({ ok: true, result }, { status: 201 })
}
