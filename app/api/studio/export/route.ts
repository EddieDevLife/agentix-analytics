import { NextResponse } from 'next/server'
import { runCrawlerScan, type CrawlerReport } from '@/lib/studio/data-crawler'
import { generateDataHealthReport, type DataHealthReport } from '@/lib/studio/data-health'
import { getAlerts, type AlertsState } from '@/lib/studio/alerts'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'

type ExportFormat = 'json' | 'csv' | 'md'

function toJsonResponse(data: unknown, filename: string): NextResponse {
  const json = JSON.stringify(data, null, 2)
  return new NextResponse(json, {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}

function toCsvResponse(data: CrawlerReport | DataHealthReport, filename: string): NextResponse {
  let csvContent = 'ID,Type,Severity,Title,Description,Entity,EntityType,Recommendation\n'

  if ('findings' in data) {
    csvContent += data.findings.map((f) =>
      [f.id, f.type, f.severity, `"${f.title.replace(/"/g, '""')}"`, `"${f.description.replace(/"/g, '""')}"`, f.entity, f.entityType, `"${f.recommendation.replace(/"/g, '""')}"`].join(','),
    ).join('\n')
  } else if ('issues' in data) {
    csvContent += data.issues.map((i) =>
      [i.id, i.type, i.severity, `"${i.title.replace(/"/g, '""')}"`, `"${i.description.replace(/"/g, '""')}"`, i.affectedEntity ?? '', i.entityType ?? '', `"${(i.recommendation ?? '').replace(/"/g, '""')}"`].join(','),
    ).join('\n')
  }

  return new NextResponse(csvContent, {
    headers: {
      'Content-Type': 'text/csv',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}

function toMdResponse(content: string, filename: string): NextResponse {
  return new NextResponse(content, {
    headers: {
      'Content-Type': 'text/markdown',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}

export async function POST(request: Request) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  const body = await request.json().catch(() => null) as {
    type?: 'crawler' | 'health' | 'alerts' | 'combined'
    format?: ExportFormat
  } | null

  if (!body?.type || !body?.format) {
    return NextResponse.json({ ok: false, message: 'type and format are required' }, { status: 400 })
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const ext = body.format === 'json' ? 'json' : body.format === 'csv' ? 'csv' : 'md'

  if (body.type === 'crawler') {
    const data = await runCrawlerScan()
    if (body.format === 'json') return toJsonResponse(data, `agentix-crawler-report-${timestamp}.${ext}`)
    if (body.format === 'csv') return toCsvResponse(data, `agentix-crawler-report-${timestamp}.${ext}`)
    return toMdResponse(
      `# Crawler Report\n\nHealth Score: ${data.summary.healthScore}/100\n\n## Findings\n\n${data.findings.map((f) => `- **[${f.severity.toUpperCase()}]** ${f.title} (${f.entity})`).join('\n')}`,
      `agentix-crawler-report-${timestamp}.${ext}`,
    )
  }

  if (body.type === 'health') {
    const data = await generateDataHealthReport()
    if (body.format === 'json') return toJsonResponse(data, `agentix-health-report-${timestamp}.${ext}`)
    if (body.format === 'csv') return toCsvResponse(data, `agentix-health-report-${timestamp}.${ext}`)
    return toMdResponse(
      `# Health Report\n\nScore: ${data.summary.healthScore}/100\n\n## Issues\n\n${data.issues.map((i) => `- **[${i.severity.toUpperCase()}]** ${i.title}`).join('\n')}`,
      `agentix-health-report-${timestamp}.${ext}`,
    )
  }

  if (body.type === 'alerts') {
    const data = await getAlerts()
    return toJsonResponse(data, `agentix-alerts-report-${timestamp}.${ext}`)
  }

  // Combined
  let crawlerReport: CrawlerReport | undefined
  let healthReport: DataHealthReport | undefined
  let alertsState: AlertsState | undefined

  try { crawlerReport = await runCrawlerScan() } catch { /* ignore */ }
  try { healthReport = await generateDataHealthReport() } catch { /* ignore */ }
  try { alertsState = await getAlerts() } catch { /* ignore */ }

  const combined = {
    generatedAt: new Date().toISOString(),
    crawler: crawlerReport ? { healthScore: crawlerReport.summary.healthScore, totalFindings: crawlerReport.summary.totalFindings } : null,
    health: healthReport ? { healthScore: healthReport.summary.healthScore, totalIssues: healthReport.summary.totalIssues } : null,
    alerts: alertsState ? {
      totalRules: alertsState.rules.length,
      activeRules: alertsState.rules.filter((r) => r.enabled).length,
      unacknowledgedAlerts: alertsState.instances.filter((a) => !a.acknowledged).length,
    } : null,
  }

  if (body.format === 'json') return toJsonResponse(combined, `agentix-combined-report-${timestamp}.${ext}`)

  let md = `# Combined Report\n\nGenerated: ${combined.generatedAt}\n\n`
  if (combined.crawler) md += `## Crawler: Health Score ${combined.crawler.healthScore}/100, ${combined.crawler.totalFindings} findings\n\n`
  if (combined.health) md += `## Health: Score ${combined.health.healthScore}/100, ${combined.health.totalIssues} issues\n\n`
  if (combined.alerts) md += `## Alerts: ${combined.alerts.activeRules}/${combined.alerts.totalRules} rules active, ${combined.alerts.unacknowledgedAlerts} pending\n\n`

  return toMdResponse(md, `agentix-combined-report-${timestamp}.${ext}`)
}
