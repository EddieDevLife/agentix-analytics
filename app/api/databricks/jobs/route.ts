import { NextRequest, NextResponse } from 'next/server'
import {
  listDatabricksJobs,
  getDatabricksJob,
  listDatabricksJobRuns,
  getDatabricksJobRun,
  runDatabricksJobNow,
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

  // List all jobs
  if (!action || action === 'list') {
    const limit = parseInt(request.nextUrl.searchParams.get('limit') || '50')
    const result = await listDatabricksJobs(limit)
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 500 })
    }
    return NextResponse.json({
      ok: true,
      jobs: result.jobs,
      totalCount: result.totalCount,
      hasMore: result.hasMore,
    })
  }

  // Get job details
  if (action === 'get') {
    const jobId = parseInt(request.nextUrl.searchParams.get('jobId') || '0')
    if (!jobId) {
      return NextResponse.json({ ok: false, error: 'jobId is required.' }, { status: 400 })
    }
    const result = await getDatabricksJob(jobId)
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 500 })
    }
    return NextResponse.json({ ok: true, job: result.job })
  }

  // List runs
  if (action === 'runs') {
    const jobId = request.nextUrl.searchParams.get('jobId')
      ? parseInt(request.nextUrl.searchParams.get('jobId')!)
      : undefined
    const limit = parseInt(request.nextUrl.searchParams.get('limit') || '25')
    const result = await listDatabricksJobRuns(jobId, limit)
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 500 })
    }
    return NextResponse.json({
      ok: true,
      runs: result.runs,
      totalCount: result.totalCount,
      hasMore: result.hasMore,
    })
  }

  // Get run details
  if (action === 'run') {
    const runId = parseInt(request.nextUrl.searchParams.get('runId') || '0')
    if (!runId) {
      return NextResponse.json({ ok: false, error: 'runId is required.' }, { status: 400 })
    }
    const result = await getDatabricksJobRun(runId)
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 500 })
    }
    return NextResponse.json({ ok: true, run: result.run })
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
  const action = body.action || 'run-now'

  // Run job now
  if (action === 'run-now') {
    const { jobId, parameters } = body
    if (!jobId) {
      return NextResponse.json({ ok: false, error: 'jobId is required.' }, { status: 400 })
    }
    const result = await runDatabricksJobNow(jobId, parameters)
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 500 })
    }
    return NextResponse.json({ ok: true, runId: result.runId })
  }

  return NextResponse.json({ ok: false, error: 'Invalid action.' }, { status: 400 })
}
