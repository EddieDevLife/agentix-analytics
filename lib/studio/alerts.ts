import { runCrawlerScan, type CrawlerFinding, type CrawlerReport } from '@/lib/studio/data-crawler'
import { generateDataHealthReport, type DataHealthReport } from '@/lib/studio/data-health'
import { recordPulseEvent } from '@/lib/pulse/events'
import { promises as fs } from 'fs'
import path from 'path'

const ALERTS_FILE = path.join(process.cwd(), '.agentix', 'alerts.json')

export type AlertSeverity = 'critical' | 'warning' | 'info'

export type AlertRule = {
  id: string
  name: string
  description: string
  enabled: boolean
  severity: AlertSeverity
  condition: AlertCondition
  createdAt: string
  triggeredAt?: string
  triggeredCount: number
}

export type AlertCondition =
  | { type: 'health_score_below'; threshold: number }
  | { type: 'finding_type_count'; findingType: string; minCount: number }
  | { type: 'critical_finding' }
  | { type: 'health_issues_count'; minCount: number }

export type AlertInstance = {
  id: string
  ruleId: string
  ruleName: string
  severity: AlertSeverity
  triggeredAt: string
  message: string
  context: Record<string, unknown>
  acknowledged: boolean
}

const DEFAULT_RULES: AlertRule[] = [
  {
    id: 'health-critical',
    name: 'Health Score Critico',
    description: 'Dispara quando o health score do ecossistema cai abaixo de 50',
    enabled: true,
    severity: 'critical',
    condition: { type: 'health_score_below', threshold: 50 },
    createdAt: new Date().toISOString(),
    triggeredCount: 0,
  },
  {
    id: 'health-warning',
    name: 'Health Score Baixo',
    description: 'Dispara quando o health score cai abaixo de 70',
    enabled: true,
    severity: 'warning',
    condition: { type: 'health_score_below', threshold: 70 },
    createdAt: new Date().toISOString(),
    triggeredCount: 0,
  },
  {
    id: 'pii-exposure',
    name: 'PII Exposto',
    description: 'Dispara quando encontra colunas com PII exposto',
    enabled: true,
    severity: 'critical',
    condition: { type: 'finding_type_count', findingType: 'exposed_pii', minCount: 1 },
    createdAt: new Date().toISOString(),
    triggeredCount: 0,
  },
  {
    id: 'no-owner-tables',
    name: 'Tabelas sem Owner',
    description: 'Dispara quando encontra tabelas criticas sem owner definido',
    enabled: true,
    severity: 'critical',
    condition: { type: 'finding_type_count', findingType: 'no_owner_critical', minCount: 1 },
    createdAt: new Date().toISOString(),
    triggeredCount: 0,
  },
  {
    id: 'stale-pipelines',
    name: 'Pipelines Stale',
    description: 'Dispara quando encontra pipelines em estado critico',
    enabled: true,
    severity: 'warning',
    condition: { type: 'finding_type_count', findingType: 'stale_pipeline', minCount: 1 },
    createdAt: new Date().toISOString(),
    triggeredCount: 0,
  },
  {
    id: 'any-critical-finding',
    name: 'Finding Critico',
    description: 'Dispara para qualquer finding de severidade critica',
    enabled: true,
    severity: 'critical',
    condition: { type: 'critical_finding' },
    createdAt: new Date().toISOString(),
    triggeredCount: 0,
  },
  {
    id: 'health-issues-high',
    name: 'Muitas Issues de Saude',
    description: 'Dispara quando o Data Health Report tem mais de 5 issues',
    enabled: true,
    severity: 'warning',
    condition: { type: 'health_issues_count', minCount: 5 },
    createdAt: new Date().toISOString(),
    triggeredCount: 0,
  },
]

export type AlertsState = {
  rules: AlertRule[]
  instances: AlertInstance[]
}

async function loadAlerts(): Promise<AlertsState> {
  try {
    const data = await fs.readFile(ALERTS_FILE, 'utf-8')
    return JSON.parse(data) as AlertsState
  } catch {
    return { rules: DEFAULT_RULES, instances: [] }
  }
}

async function saveAlerts(state: AlertsState): Promise<void> {
  await fs.mkdir(path.dirname(ALERTS_FILE), { recursive: true })
  await fs.writeFile(ALERTS_FILE, JSON.stringify(state, null, 2))
}

function evaluateCondition(condition: AlertCondition, context: { crawlerReport?: CrawlerReport; healthReport?: DataHealthReport }): AlertInstance[] {
  const alerts: AlertInstance[] = []

  if (condition.type === 'health_score_below') {
    const score = context.crawlerReport?.summary.healthScore ?? 100
    if (score < condition.threshold) {
      alerts.push({
        id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        ruleId: '',
        ruleName: '',
        severity: score < 30 ? 'critical' : 'warning',
        triggeredAt: new Date().toISOString(),
        message: `Health score ${score} esta abaixo do threshold ${condition.threshold}`,
        context: { score, threshold: condition.threshold },
        acknowledged: false,
      })
    }
  }

  if (condition.type === 'finding_type_count') {
    const findings = context.crawlerReport?.findings ?? []
    const matching = findings.filter((f: CrawlerFinding) => f.type === condition.findingType)
    if (matching.length >= condition.minCount) {
      alerts.push({
        id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        ruleId: '',
        ruleName: '',
        severity: 'critical',
        triggeredAt: new Date().toISOString(),
        message: `${matching.length} finding(s) do tipo "${condition.findingType}" detectado(s) (minimo: ${condition.minCount})`,
        context: { count: matching.length, findingType: condition.findingType, findings: matching.slice(0, 5) },
        acknowledged: false,
      })
    }
  }

  if (condition.type === 'critical_finding') {
    const findings = context.crawlerReport?.findings ?? []
    const critical = findings.filter((f: CrawlerFinding) => f.severity === 'critical')
    for (const finding of critical.slice(0, 10)) {
      alerts.push({
        id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${finding.id}`,
        ruleId: '',
        ruleName: '',
        severity: 'critical',
        triggeredAt: new Date().toISOString(),
        message: finding.title,
        context: { entity: finding.entity, description: finding.description, recommendation: finding.recommendation },
        acknowledged: false,
      })
    }
  }

  if (condition.type === 'health_issues_count') {
    const issues = context.healthReport?.issues ?? []
    if (issues.length >= condition.minCount) {
      alerts.push({
        id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        ruleId: '',
        ruleName: '',
        severity: 'warning',
        triggeredAt: new Date().toISOString(),
        message: `${issues.length} issues de saude detectadas no Data Health Report (minimo: ${condition.minCount})`,
        context: { count: issues.length, issues: issues.slice(0, 5) },
        acknowledged: false,
      })
    }
  }

  return alerts
}

export async function evaluateAndTriggerAlerts(): Promise<{ triggered: number; alerts: AlertInstance[] }> {
  const state = await loadAlerts()
  const enabledRules = state.rules.filter((r) => r.enabled)

  let crawlerReport: CrawlerReport | undefined
  let healthReport: DataHealthReport | undefined

  try {
    crawlerReport = await runCrawlerScan()
  } catch {
    // Crawler pode falhar se Databricks nao estiver configurado
  }

  try {
    const healthResult = await generateDataHealthReport()
    healthReport = healthResult
  } catch {
    // Health report pode falhar se Databricks nao estiver configurado
  }

  const context = { crawlerReport, healthReport }
  const newAlerts: AlertInstance[] = []

  for (const rule of enabledRules) {
    const alerts = evaluateCondition(rule.condition, context)
    for (const alert of alerts) {
      alert.ruleId = rule.id
      alert.ruleName = rule.name
      alert.severity = rule.severity
      newAlerts.push(alert)

      rule.triggeredCount++
      rule.triggeredAt = new Date().toISOString()
    }
  }

  if (newAlerts.length > 0) {
    state.instances.unshift(...newAlerts)
    // Manter maximo 100 alertas
    state.instances = state.instances.slice(0, 100)
    await saveAlerts(state)

    for (const alert of newAlerts) {
      recordPulseEvent({
        type: 'databricks_tool_call',
        source: 'analytics-alerts',
        payload: { action: 'alert_triggered', ruleId: alert.ruleId, ruleName: alert.ruleName, message: alert.message },
        metadata: {
          tool_name: `alert:${alert.ruleId}`,
          execution_mode: 'executed',
          success: true,
        },
      })
    }
  }

  return { triggered: newAlerts.length, alerts: newAlerts }
}

export async function getAlerts(): Promise<AlertsState> {
  return loadAlerts()
}

export async function acknowledgeAlert(alertId: string): Promise<boolean> {
  const state = await loadAlerts()
  const alert = state.instances.find((a) => a.id === alertId)
  if (!alert) return false

  alert.acknowledged = true
  await saveAlerts(state)
  return true
}

export async function updateAlertRule(ruleId: string, updates: Partial<Pick<AlertRule, 'enabled'>>): Promise<boolean> {
  const state = await loadAlerts()
  const rule = state.rules.find((r) => r.id === ruleId)
  if (!rule) return false

  if (updates.enabled !== undefined) rule.enabled = updates.enabled
  await saveAlerts(state)
  return true
}
