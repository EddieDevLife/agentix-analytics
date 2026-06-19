import { executeDatabricksStatement, getDatabricksConnectionStatus } from '@/lib/databricks/client'
import {
  buildAiExtractSql,
  validateAiExtractRequest,
  validateReadonlySql,
} from '@/lib/databricks/sql'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'
import type { DatabricksAiExtractPreviewRequest } from '@/lib/databricks/types'

export async function POST(req: Request) {
  const authError = await requireAgentixAuth(req)
  if (authError) return authError

  const body = await req.json().catch(() => null) as DatabricksAiExtractPreviewRequest | null

  if (!body) {
    return Response.json({ ok: false, error: 'request body is required' }, { status: 400 })
  }

  if (!['text', 'table'].includes(body.sourceType)) {
    return Response.json({ ok: false, error: 'sourceType must be text or table' }, { status: 400 })
  }

  const errors = validateAiExtractRequest({
    sourceType: body.sourceType,
    text: body.text,
    tableName: body.tableName,
    contentColumn: body.contentColumn,
    extractionSchema: body.extractionSchema,
  })

  if (errors.length > 0) {
    return Response.json({ ok: false, blocked: true, errors }, { status: 400 })
  }

  let statement: string
  try {
    statement = buildAiExtractSql({
      sourceType: body.sourceType,
      text: body.text,
      tableName: body.tableName,
      contentColumn: body.contentColumn,
      extractionSchema: body.extractionSchema,
      instructions: body.instructions,
      limit: body.limit,
      enableCitations: body.enableCitations,
      enableConfidenceScores: body.enableConfidenceScores,
    })
  } catch (error) {
    return Response.json(
      { ok: false, blocked: true, errors: [error instanceof Error ? error.message : 'Invalid request.'] },
      { status: 400 },
    )
  }

  const validation = validateReadonlySql(statement)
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
      statement,
      catalog: body.catalog || status.config.catalog,
      schema: body.schema || status.config.schema,
      sourceType: body.sourceType,
    },
  }

  if (!body.confirmed) {
    return Response.json(dryRun)
  }

  const result = await executeDatabricksStatement({
    statement,
    catalog: body.catalog,
    schema: body.schema,
    confirmed: true,
    waitTimeout: '10s',
  })

  return Response.json(
    {
      ...result,
      validation,
      connection: status,
      generatedSql: statement,
    },
    { status: result.ok ? 200 : 502 },
  )
}
