import { NextRequest, NextResponse } from 'next/server'
import {
  listDatabricksPipelines,
  getDatabricksPipeline,
  listDatabricksPipelineUpdates,
  startDatabricksPipeline,
  stopDatabricksPipeline,
} from '@/lib/databricks/client'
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

  const action = request.nextUrl.searchParams.get('action')

  // List all pipelines
  if (!action || action === 'list') {
    const maxResults = parseInt(request.nextUrl.searchParams.get('maxResults') || '25')
    const result = await listDatabricksPipelines(maxResults)
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 500 })
    }
    return NextResponse.json({
      ok: true,
      pipelines: result.pipelines,
      nextPageToken: result.nextPageToken,
    })
  }

  // Get pipeline details
  if (action === 'get') {
    const pipelineId = request.nextUrl.searchParams.get('pipelineId')
    if (!pipelineId) {
      return NextResponse.json({ ok: false, error: 'pipelineId is required.' }, { status: 400 })
    }
    const result = await getDatabricksPipeline(pipelineId)
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 500 })
    }
    return NextResponse.json({ ok: true, pipeline: result.pipeline })
  }

  // List pipeline updates
  if (action === 'updates') {
    const pipelineId = request.nextUrl.searchParams.get('pipelineId')
    if (!pipelineId) {
      return NextResponse.json({ ok: false, error: 'pipelineId is required.' }, { status: 400 })
    }
    const maxResults = parseInt(request.nextUrl.searchParams.get('maxResults') || '25')
    const result = await listDatabricksPipelineUpdates(pipelineId, maxResults)
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 500 })
    }
    return NextResponse.json({
      ok: true,
      updates: result.updates,
      nextPageToken: result.nextPageToken,
    })
  }

  return NextResponse.json({ ok: false, error: 'Invalid action.' }, { status: 400 })
}

export async function POST(request: NextRequest) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    return NextResponse.json(
      { ok: false, error: 'Databricks not configured.', missingEnvVars: status.missingEnvVars },
      { status: 503 },
    )
  }

  const body = await request.json()
  const { action, pipelineId, fullRefresh } = body

  if (!pipelineId) {
    return NextResponse.json({ ok: false, error: 'pipelineId is required.' }, { status: 400 })
  }

  // Start pipeline
  if (action === 'start') {
    const result = await startDatabricksPipeline(pipelineId, fullRefresh)
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 500 })
    }
    return NextResponse.json({ ok: true })
  }

  // Stop pipeline
  if (action === 'stop') {
    const result = await stopDatabricksPipeline(pipelineId)
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 500 })
    }
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ ok: false, error: 'Invalid action.' }, { status: 400 })
}
