import { runCrawlerScan, type CrawlerReport, type CrawlerFinding } from '@/lib/studio/data-crawler'
import { generateDataHealthReport, type DataHealthReport, type HealthIssue } from '@/lib/studio/data-health'
import { getAlerts, type AlertsState } from '@/lib/studio/alerts'

export type ExportFormat = 'json' | 'csv' | 'md'

export type ExportReport = {
  type: 'crawler' | 'health' | 'alerts' | 'combined'
  generatedAt: string
  data: CrawlerReport | DataHealthReport | AlertsState | CombinedReport
}

export type CombinedReport = {
  crawlerReport?: CrawlerReport
  healthReport?: DataHealthReport
  alertsState?: AlertsState
  summary: {
    healthScore: number
    totalFindings: number
    criticalAlerts: number
    warningAlerts: number
    totalIssues: number
  }
}

function findingToCsvRow(finding: CrawlerFinding): string {
  return [
    finding.id,
    finding.type,
    finding.severity,
    `"${finding.title.replace(/"/g, '""')}"`,
    `"${finding.description.replace(/"/g, '""')}"`,
    finding.entity,
    finding.entityType,
    `"${finding.recommendation.replace(/"/g, '""')}"`,
  ].join(',')
}

function issueToCsvRow(issue: HealthIssue): string {
  return [
    issue.id,
    issue.type,
    issue.severity,
    `"${issue.title.replace(/"/g, '""')}"`,
    `"${issue.description.replace(/"/g, '""')}"`,
    issue.affectedEntity ?? '',
    issue.entityType ?? '',
    `"${(issue.recommendation ?? '').replace(/"/g, '""')}"`,
  ].join(',')
}

export function exportToJson(data: unknown, filename: string): void {
  const json = JSON.stringify(data, null, 2)
  downloadFile(json, filename, 'application/json')
}

export function exportToCsv(data: CrawlerReport | DataHealthReport, filename: string): void {
  let csvContent = ''

  if ('findings' in data) {
    // Crawler report
    csvContent = 'ID,Type,Severity,Title,Description,Entity,EntityType,Recommendation\n'
    csvContent += data.findings.map(findingToCsvRow).join('\n')
  } else if ('issues' in data) {
    // Health report
    csvContent = 'ID,Type,Severity,Title,Description,Entity,EntityType,Recommendation\n'
    csvContent += data.issues.map(issueToCsvRow).join('\n')
  }

  downloadFile(csvContent, filename, 'text/csv')
}

export function exportToMarkdown(report: ExportReport, filename: string): void {
  let md = `# Report: ${report.type}\n\n`
  md += `Generated: ${new Date(report.generatedAt).toLocaleString('pt-BR')}\n\n`

  if (report.type === 'crawler' && 'findings' in report.data) {
    const crawler = report.data as CrawlerReport
    md += `## Health Score: ${crawler.summary.healthScore}/100\n\n`
    md += `### Scope\n- Catalogs: ${crawler.scope.catalogs}\n- Schemas: ${crawler.scope.schemas}\n- Tables: ${crawler.scope.tables}\n- Volumes: ${crawler.scope.volumes}\n- Jobs: ${crawler.scope.jobs}\n- Pipelines: ${crawler.scope.pipelines}\n\n`
    md += `### Summary\n- Total Findings: ${crawler.summary.totalFindings}\n- Critical: ${crawler.summary.critical}\n- Warnings: ${crawler.summary.warnings}\n- Info: ${crawler.summary.info}\n\n`
    md += `### Findings\n\n${crawler.findings.map((f) => `- **[${f.severity.toUpperCase()}]** ${f.title}\n  - Entity: ${f.entity}\n  - ${f.description}\n  - Recommendation: ${f.recommendation}`).join('\n\n')}`
  } else if (report.type === 'health' && 'issues' in report.data) {
    const health = report.data as DataHealthReport
    md += `## Health Score: ${health.summary.healthScore}/100\n\n`
    md += `### Summary\n- Total Issues: ${health.summary.totalIssues}\n- Critical: ${health.summary.criticalIssues}\n- High: ${health.summary.highIssues}\n- Medium: ${health.summary.mediumIssues}\n- Low: ${health.summary.lowIssues}\n\n`
    md += `### Issues\n\n${health.issues.map((i) => `- **[${i.severity.toUpperCase()}]** ${i.title}\n  - Entity: ${i.affectedEntity}\n  - ${i.description}\n  - Recommendation: ${i.recommendation}`).join('\n\n')}`
  } else if (report.type === 'combined') {
    const combined = report.data as CombinedReport
    md += `## Summary\n\n`
    md += `- Health Score (Crawler): ${combined.summary.healthScore}/100\n`
    md += `- Total Findings: ${combined.summary.totalFindings}\n`
    md += `- Critical Alerts: ${combined.summary.criticalAlerts}\n`
    md += `- Warning Alerts: ${combined.summary.warningAlerts}\n`
    md += `- Health Issues: ${combined.summary.totalIssues}\n\n`

    if (combined.crawlerReport) {
      md += `## Crawler Report\n\nHealth Score: ${combined.crawlerReport.summary.healthScore}/100\n\n`
      md += combined.crawlerReport.findings.slice(0, 20).map((f) => `- **[${f.severity.toUpperCase()}]** ${f.title} (${f.entity})`).join('\n')
      md += '\n\n'
    }

    if (combined.healthReport) {
      md += `## Health Report\n\n${combined.healthReport.issues.slice(0, 20).map((i) => `- **[${i.severity.toUpperCase()}]** ${i.title}`).join('\n')}\n\n`
    }
  } else if (report.type === 'alerts' && 'rules' in report.data) {
    const alerts = report.data as AlertsState
    md += `### Rules\n\n${alerts.rules.map((r) => `- **${r.name}** (${r.enabled ? 'enabled' : 'disabled'}) - triggered ${r.triggeredCount}x`).join('\n')}\n\n`
    md += `### Recent Alerts\n\n${alerts.instances.slice(0, 20).map((a) => `- **[${a.severity.toUpperCase()}]** ${a.ruleName}: ${a.message} (${a.acknowledged ? 'acked' : 'pending'})`).join('\n')}`
  }

  downloadFile(md, filename, 'text/markdown')
}

function downloadFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export async function generateAndExportReport(
  type: 'crawler' | 'health' | 'alerts' | 'combined',
  format: ExportFormat,
): Promise<void> {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  let report: ExportReport

  if (type === 'crawler') {
    const data = await runCrawlerScan()
    report = { type, generatedAt: new Date().toISOString(), data }
  } else if (type === 'health') {
    const data = await generateDataHealthReport()
    report = { type, generatedAt: new Date().toISOString(), data }
  } else if (type === 'alerts') {
    const data = await getAlerts()
    report = { type, generatedAt: new Date().toISOString(), data }
  } else {
    // Combined
    let crawlerReport: CrawlerReport | undefined
    let healthReport: DataHealthReport | undefined
    let alertsState: AlertsState | undefined

    try { crawlerReport = await runCrawlerScan() } catch { /* ignore */ }
    try { healthReport = await generateDataHealthReport() } catch { /* ignore */ }
    try { alertsState = await getAlerts() } catch { /* ignore */ }

    const combined: CombinedReport = {
      crawlerReport,
      healthReport,
      alertsState,
      summary: {
        healthScore: crawlerReport?.summary.healthScore ?? 100,
        totalFindings: crawlerReport?.summary.totalFindings ?? 0,
        criticalAlerts: alertsState?.instances.filter((a) => a.severity === 'critical' && !a.acknowledged).length ?? 0,
        warningAlerts: alertsState?.instances.filter((a) => a.severity === 'warning' && !a.acknowledged).length ?? 0,
        totalIssues: healthReport?.issues.length ?? 0,
      },
    }

    report = { type, generatedAt: new Date().toISOString(), data: combined }
  }

  const ext = format === 'json' ? 'json' : format === 'csv' ? 'csv' : 'md'
  const filename = `agentix-${type}-report-${timestamp}.${ext}`

  if (format === 'json') {
    exportToJson(report, filename)
  } else if (format === 'csv') {
    if (type === 'alerts' || type === 'combined') {
      exportToJson(report, filename.replace('.csv', '.json'))
    } else {
      exportToCsv(report.data as CrawlerReport | DataHealthReport, filename)
    }
  } else {
    exportToMarkdown(report, filename)
  }
}
