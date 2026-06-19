import { NextRequest, NextResponse } from 'next/server'
import { listUnitySchemas } from '@/lib/databricks/client'
import { getDatabricksConnectionStatus } from '@/lib/databricks/client'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'

export async function GET(request: NextRequest) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    return NextResponse.json(
      { ok: false, error: 'Databricks not configured.', missingEnvVars: status.missingEnvVars },
      { status: 503 },
    )
  }

  const catalogName = request.nextUrl.searchParams.get('catalog_name')
  if (!catalogName) {
    return NextResponse.json(
      { ok: false, error: 'catalog_name query parameter is required.' },
      { status: 400 },
    )
  }

  const result = await listUnitySchemas(catalogName)

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error },
      { status: 500 },
    )
  }

  return NextResponse.json({ ok: true, schemas: result.schemas })
}
