import { NextResponse } from 'next/server'
import { runCrawlerScan } from '@/lib/studio/data-crawler'
import { recordPulseEvent } from '@/lib/pulse/events'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'

export async function GET(request: Request) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  const report = await runCrawlerScan()

  recordPulseEvent({
    type: 'databricks_tool_call',
    source: 'analytics-data-crawler',
    payload: {
      action: 'crawler_scan',
      scope: report.scope,
      summary: report.summary,
      durationMs: report.durationMs,
    },
    metadata: {
      tool_name: 'data_crawler',
      execution_mode: 'executed',
      success: true,
      duration_ms: report.durationMs,
    },
  })

  return NextResponse.json({ ok: true, report })
}

export async function POST(request: Request) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  const report = await runCrawlerScan()

  recordPulseEvent({
    type: 'databricks_tool_call',
    source: 'analytics-data-crawler',
    payload: {
      action: 'crawler_scan_manual',
      scope: report.scope,
      summary: report.summary,
      durationMs: report.durationMs,
    },
    metadata: {
      tool_name: 'data_crawler',
      execution_mode: 'executed',
      success: true,
      duration_ms: report.durationMs,
    },
  })

  return NextResponse.json({ ok: true, report }, { status: 201 })
}
