import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { AGENTIX_CONTRACT_VERSION } from '@/lib/agentix/contracts'
import { buildAgentixAuthHeaders } from '@/lib/security/agentix-auth'

export type PulseEventType =
  | 'workflow_execute'
  | 'workflow_preview'
  | 'databricks_tool_call'
  | 'databricks_sql_execute'
  | 'databricks_ai_extract'
  | 'databricks_job_run'
  | 'databricks_pipeline_start'
  | 'databricks_pipeline_stop'
  | 'mcp_tool_call'
  | 'lineage_analyze'
  | 'studio_run'
  | 'cron_job_executed'
  | 'cron_job_failed'
  | 'cron_job_manual_trigger'

export type PulseEvent = {
  schemaVersion?: typeof AGENTIX_CONTRACT_VERSION
  id: string
  type: PulseEventType
  source: string
  timestamp: string
  payload: Record<string, unknown>
  metadata: {
    workflow_id?: string
    agent_id?: string
    tool_id?: string
    tool_name?: string
    execution_mode?: 'preview' | 'execute' | 'dry_run' | 'executed' | 'scheduled' | 'manual'
    success: boolean
    duration_ms?: number
    error?: string
  }
  correlationId?: string
}

const maxEvents = 500

export function recordPulseEvent(event: Omit<PulseEvent, 'id' | 'timestamp'>): PulseEvent {
  const pulseEvent: PulseEvent = {
    schemaVersion: AGENTIX_CONTRACT_VERSION,
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
    ...event,
  }

  const events = readEvents()
  events.unshift(pulseEvent)
  writeEvents(events.slice(0, maxEvents))

  return pulseEvent
}

export function readEvents(type?: PulseEventType, limit = 50): PulseEvent[] {
  const events = readEventsFile()
  let filtered = events

  if (type) {
    filtered = filtered.filter((e) => e.type === type)
  }

  return filtered.slice(0, Math.max(1, Math.min(200, limit)))
}

export function sendPulseEventToRemote(event: PulseEvent): Promise<boolean> {
  const pulseUrl = process.env.PULSE_EVENT_URL?.trim()
  if (!pulseUrl) return Promise.resolve(false)

  const body = JSON.stringify({
    schemaVersion: AGENTIX_CONTRACT_VERSION,
    ...event,
  })

  return fetch(pulseUrl, {
    method: 'POST',
    headers: buildAgentixAuthHeaders({
      method: 'POST',
      url: pulseUrl,
      source: 'analytics',
      body,
      headers: { 'Content-Type': 'application/json' },
    }),
    body,
    signal: AbortSignal.timeout(5000),
  })
    .then(() => true)
    .catch(() => false)
}

export async function recordAndSendPulseEvent(
  event: Omit<PulseEvent, 'id' | 'timestamp'>,
): Promise<PulseEvent> {
  const recorded = recordPulseEvent(event)
  sendPulseEventToRemote(recorded)
  return recorded
}

export function getDatabricksStats(): {
  totalCalls: number
  successfulCalls: number
  failedCalls: number
  byToolType: Record<string, { count: number; success: number; failed: number }>
  lastEventAt?: string
} {
  const events = readEvents()
  const databricksEvents = events.filter(
    (e) => e.type.startsWith('databricks_'),
  )

  const byToolType: Record<string, { count: number; success: number; failed: number }> = {}

  for (const event of databricksEvents) {
    const toolType = String(event.metadata.tool_id || 'unknown')
    if (!byToolType[toolType]) {
      byToolType[toolType] = { count: 0, success: 0, failed: 0 }
    }
    byToolType[toolType].count++
    if (event.metadata.success) {
      byToolType[toolType].success++
    } else {
      byToolType[toolType].failed++
    }
  }

  return {
    totalCalls: databricksEvents.length,
    successfulCalls: databricksEvents.filter((e) => e.metadata.success).length,
    failedCalls: databricksEvents.filter((e) => !e.metadata.success).length,
    byToolType,
    lastEventAt: databricksEvents[0]?.timestamp,
  }
}

function eventsPath(): string {
  return join(process.cwd(), '.agentix', 'pulse-events.json')
}

function readEventsFile(): PulseEvent[] {
  const path = eventsPath()
  const data = readJson(path, [])
  if (!Array.isArray(data)) return []
  return data.filter(isPulseEvent)
}

function writeEvents(events: PulseEvent[]) {
  const path = eventsPath()
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(events, null, 2), 'utf-8')
}

function readJson(path: string, fallback: unknown): unknown {
  if (!existsSync(path)) return fallback
  try {
    return JSON.parse(readFileSync(path, 'utf-8'))
  } catch {
    return fallback
  }
}

function isPulseEvent(value: unknown): value is PulseEvent {
  if (!value || typeof value !== 'object') return false
  const event = value as Partial<PulseEvent>
  return (
    typeof event.id === 'string' &&
    typeof event.type === 'string' &&
    typeof event.source === 'string' &&
    typeof event.timestamp === 'string' &&
    typeof event.payload === 'object' &&
    typeof event.metadata === 'object'
  )
}
