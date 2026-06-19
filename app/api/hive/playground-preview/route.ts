import type { HiveRunRequest } from '@/lib/agentix/types'
import { validateWorkflow } from '@/lib/agentix/workflow'
import { buildAgentixAuthHeaders, requireAgentixAuth } from '@/lib/security/agentix-auth'

export async function POST(req: Request) {
  const authError = await requireAgentixAuth(req)
  if (authError) return authError

  const body = await req.json().catch(() => null) as HiveRunRequest | null

  if (!body?.workflow || !body.input) {
    return Response.json(
      { valid: false, errors: ['workflow and input are required'], warnings: [] },
      { status: 400 },
    )
  }

  const localValidation = validateWorkflow(body.workflow)
  if (!localValidation.valid) {
    return Response.json(
      {
        valid: false,
        source: 'analytics',
        errors: localValidation.errors,
        warnings: localValidation.warnings,
        execution_order: localValidation.executionOrder,
      },
      { status: 422 },
    )
  }

  const hivePreviewUrl = resolveHivePreviewUrl()

  try {
    const requestBody = JSON.stringify({
      ...body,
      schemaVersion: 'agentix.contracts.v1',
    })
    const headers = buildAgentixAuthHeaders({
      method: 'POST',
      url: hivePreviewUrl,
      source: 'analytics-playground',
      body: requestBody,
      headers: {
        accept: 'application/json',
        'Content-Type': 'application/json',
      },
    })

    const response = await fetch(hivePreviewUrl, {
      method: 'POST',
      headers,
      body: requestBody,
    })
    const data = await response.json().catch(() => ({}))

    return Response.json(
      {
        source: 'hive',
        upstream: hivePreviewUrl,
        ...data,
      },
      { status: response.status },
    )
  } catch (error) {
    return Response.json(
      {
        valid: false,
        source: 'analytics',
        upstream: hivePreviewUrl,
        errors: ['Hive preview endpoint unavailable.'],
        warnings: ['Start agentix-hive with uvicorn src.pulse_api:app --reload --port 8788.'],
        detail: error instanceof Error ? error.message : 'Unknown error',
        localValidation,
      },
      { status: 502 },
    )
  }
}

function resolveHivePreviewUrl(): string {
  const explicit = process.env.HIVE_PLAYGROUND_PREVIEW_URL?.trim()
  if (explicit) return explicit

  const hiveBaseUrl = process.env.HIVE_BASE_URL?.trim().replace(/\/+$/, '')
  return `${hiveBaseUrl || 'http://localhost:8788'}/api/playground/preview`
}
