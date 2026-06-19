import type { HiveRunRequest } from '@/lib/agentix/types'
import { validateWorkflow } from '@/lib/agentix/workflow'
import { recordWorkflowRun } from '@/lib/studio/workflow-store'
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

  if (body.mode !== 'execute') {
    return Response.json(
      { valid: false, errors: ['mode must be execute for this endpoint'], warnings: [] },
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

  const hiveExecuteUrl = resolveHiveExecuteUrl()

  try {
    const requestBody = JSON.stringify({
      ...body,
      schemaVersion: 'agentix.contracts.v1',
    })
    const headers = buildAgentixAuthHeaders({
      method: 'POST',
      url: hiveExecuteUrl,
      source: 'analytics-playground-execute',
      body: requestBody,
      headers: {
        accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Agentix-Mode': 'execute',
      },
    })

    const response = await fetch(hiveExecuteUrl, {
      method: 'POST',
      headers,
      body: requestBody,
    })
    const data = await response.json().catch(() => ({}))
    const executed = response.ok && data.executed !== false

    const workflowId = body.workflow.id
    if (workflowId && executed) {
      recordWorkflowRun(workflowId, 'execute')
    }

    await sendPulseEvent({
      event_type: 'workflow_execute',
      workflow_id: workflowId,
      workflow_name: body.workflow.name,
      mode: 'execute',
      status: executed ? 'accepted' : 'failed',
      execution_mode: executed ? 'execute' : 'dry_run',
      input_length: body.input.length,
      agents_count: body.workflow.agents.length,
      mcp_servers_count: body.workflow.mcpServers.length,
      hive_response: data,
      timestamp: new Date().toISOString(),
    })

    return Response.json(
      {
        source: 'hive',
        upstream: hiveExecuteUrl,
        ...data,
        executed,
      },
      { status: response.status },
    )
  } catch (error) {
    return Response.json(
      {
        valid: false,
        source: 'analytics',
        upstream: hiveExecuteUrl,
        executed: false,
        errors: ['Hive execute endpoint unavailable.'],
        warnings: ['Start agentix-hive with uvicorn src.pulse_api:app --reload --port 8788.'],
        detail: error instanceof Error ? error.message : 'Unknown error',
        localValidation,
      },
      { status: 502 },
    )
  }
}

async function sendPulseEvent(event: Record<string, unknown>) {
  const pulseUrl = resolvePulseUrl()
  const body = JSON.stringify({
    schemaVersion: 'agentix.contracts.v1',
    ...event,
  })

  try {
    const headers = buildAgentixAuthHeaders({
      method: 'POST',
      url: pulseUrl,
      source: 'analytics',
      body,
      headers: { 'Content-Type': 'application/json' },
    })

    await fetch(pulseUrl, {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(5000),
    })
  } catch {
    // Pulse event sending is best-effort, don't fail the request
  }
}

function resolveHiveExecuteUrl(): string {
  const explicit = process.env.HIVE_EXECUTE_URL?.trim()
  if (explicit) return explicit

  const hiveBaseUrl = process.env.HIVE_BASE_URL?.trim().replace(/\/+$/, '')
  return `${hiveBaseUrl || 'http://localhost:8788'}/api/playground/execute`
}

function resolvePulseUrl(): string {
  const explicit = process.env.PULSE_EVENT_URL?.trim()
  if (explicit) return explicit

  const hiveBaseUrl = process.env.HIVE_BASE_URL?.trim().replace(/\/+$/, '')
  return `${hiveBaseUrl || 'http://localhost:8788'}/api/pulse/events`
}
