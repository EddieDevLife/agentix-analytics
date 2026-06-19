import { NextRequest, NextResponse } from 'next/server'
import { listUnityVolumes } from '@/lib/databricks/client'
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
  const schemaName = request.nextUrl.searchParams.get('schema_name')

  if (!catalogName || !schemaName) {
    return NextResponse.json(
      { ok: false, error: 'catalog_name and schema_name query parameters are required.' },
      { status: 400 },
    )
  }

  const result = await listUnityVolumes(catalogName, schemaName)

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error },
      { status: 500 },
    )
  }

  return NextResponse.json({ ok: true, volumes: result.volumes })
}
