import { NextResponse } from 'next/server'
import { generateDataHealthReport } from '@/lib/studio/data-health'
import { recordPulseEvent } from '@/lib/pulse/events'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'

export async function GET(request: Request) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  // Generate the report
  const report = await generateDataHealthReport()

  // Record Pulse event
  recordPulseEvent({
    type: 'databricks_tool_call',
    source: 'analytics-health-report',
    payload: {
      action: 'generate_health_report',
      healthScore: report.summary.healthScore,
      totalIssues: report.summary.totalIssues,
      criticalIssues: report.summary.criticalIssues,
    },
    metadata: {
      tool_name: 'data_health_report',
      execution_mode: 'executed',
      success: true,
    },
  })

  return NextResponse.json({ ok: true, report })
}

export async function POST(request: Request) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  // POST triggers a fresh report generation
  const report = await generateDataHealthReport()

  recordPulseEvent({
    type: 'databricks_tool_call',
    source: 'analytics-health-report',
    payload: {
      action: 'generate_health_report_manual',
      healthScore: report.summary.healthScore,
      totalIssues: report.summary.totalIssues,
      criticalIssues: report.summary.criticalIssues,
      highIssues: report.summary.highIssues,
    },
    metadata: {
      tool_name: 'data_health_report',
      execution_mode: 'executed',
      success: true,
    },
  })

  return NextResponse.json({ ok: true, report }, { status: 201 })
}
