import { executeDatabricksStatement, getDatabricksConnectionStatus } from '@/lib/databricks/client'
import { validateReadonlySql } from '@/lib/databricks/sql'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'
import type { DatabricksSqlPreviewRequest } from '@/lib/databricks/types'

export async function POST(req: Request) {
  const authError = await requireAgentixAuth(req)
  if (authError) return authError

  const body = await req.json().catch(() => null) as DatabricksSqlPreviewRequest | null

  if (!body?.statement) {
    return Response.json({ ok: false, error: 'statement is required' }, { status: 400 })
  }

  const validation = validateReadonlySql(body.statement)
  if (!validation.safe) {
    return Response.json({ ok: false, blocked: true, validation }, { status: 409 })
  }

  const status = getDatabricksConnectionStatus()
  const dryRun = {
    ok: true,
    mode: 'dry_run',
    blocked: false,
    validation,
    connection: status,
    request: {
      statement: validation.normalizedStatement,
      catalog: body.catalog || status.config.catalog,
      schema: body.schema || status.config.schema,
      waitTimeout: body.waitTimeout || '10s',
    },
  }

  if (!body.confirmed) {
    return Response.json(dryRun)
  }

  const result = await executeDatabricksStatement({
    ...body,
    statement: validation.normalizedStatement,
  })

  return Response.json(
    {
      ...result,
      validation,
      connection: status,
    },
    { status: result.ok ? 200 : 502 },
  )
}
