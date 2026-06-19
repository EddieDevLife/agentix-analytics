import { NextRequest, NextResponse } from 'next/server'
import {
  executeDatabricksTool,
  listDatabricksTools,
} from '@/lib/databricks/tool-resolver'
import { getDatabricksConnectionStatus } from '@/lib/databricks/client'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'

export async function GET(request: NextRequest) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  const action = request.nextUrl.searchParams.get('action')

  // List available Databricks tools
  if (!action || action === 'list') {
    return NextResponse.json({
      ok: true,
      tools: listDatabricksTools(),
      configured: getDatabricksConnectionStatus().configured,
    })
  }

  return NextResponse.json({ ok: false, error: 'Invalid action.' }, { status: 400 })
}

export async function POST(request: NextRequest) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  const status = getDatabricksConnectionStatus()
  const configured = status.configured

  const body = await request.json().catch(() => null) as {
    toolId?: string
    input?: Record<string, unknown>
    confirmed?: boolean
  } | null

  if (!body?.toolId) {
    return NextResponse.json({ ok: false, error: 'toolId is required.' }, { status: 400 })
  }

  // If not configured, return a dry-run response with available tools info
  if (!configured) {
    return NextResponse.json({
      ok: false,
      blocked: true,
      error: 'Databricks not configured. Set DATABRICKS_HOST, DATABRICKS_TOKEN, and DATABRICKS_SQL_WAREHOUSE_ID.',
      missingEnvVars: status.missingEnvVars,
      availableTools: listDatabricksTools().map((t) => ({ id: t.id, name: t.name, dangerous: t.dangerous })),
    }, { status: 503 })
  }

  const result = await executeDatabricksTool(
    body.toolId,
    body.input || {},
    body.confirmed || false,
  )

  // Check for confirmation-required errors (blocked)
  if (!result.ok && result.error?.includes('confirmation')) {
    return NextResponse.json({ ...result, blocked: true }, { status: 409 })
  }

  return NextResponse.json(result, { status: result.ok ? 200 : 502 })
}
