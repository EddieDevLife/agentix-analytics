import cron from 'node-cron'
import { importExecutionHistory } from './execution-history-importer'
import { runCrawlerScan } from './data-crawler'
import { recordPulseEvent } from '@/lib/pulse/events'
import { promises as fs } from 'fs'
import path from 'path'

const SCHEDULES_FILE = path.join(process.cwd(), '.agentix', 'cron-schedules.json')

export type CronScheduleConfig = {
  id: string
  name: string
  cronExpression: string
  enabled: boolean
  lastRunAt?: string
  lastRunResult?: {
    ok: boolean
    message?: string
    stats?: Record<string, unknown>
  }
  createdAt: string
}

type ScheduleState = {
  schedules: CronScheduleConfig[]
}

const DEFAULT_SCHEDULES: ScheduleState = {
  schedules: [
    {
      id: 'import-history',
      name: 'Execution History Import',
      cronExpression: '0 */6 * * *',
      enabled: false,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'crawler-scan',
      name: 'Data Crawler Scan',
      cronExpression: '0 2 * * *',
      enabled: false,
      createdAt: new Date().toISOString(),
    },
  ],
}

let schedulesState: ScheduleState | null = null
type ScheduledTask = ReturnType<typeof cron.schedule>
const cronJobs = new Map<string, ScheduledTask>()

async function loadSchedules(): Promise<ScheduleState> {
  try {
    const data = await fs.readFile(SCHEDULES_FILE, 'utf-8')
    return JSON.parse(data) as ScheduleState
  } catch {
    return DEFAULT_SCHEDULES
  }
}

async function saveSchedules(state: ScheduleState): Promise<void> {
  await fs.mkdir(path.dirname(SCHEDULES_FILE), { recursive: true })
  await fs.writeFile(SCHEDULES_FILE, JSON.stringify(state, null, 2))
}

function registerCronJob(config: CronScheduleConfig) {
  if (cronJobs.has(config.id)) {
    const existing = cronJobs.get(config.id)!
    existing.stop()
    cronJobs.delete(config.id)
  }

  if (!config.enabled) return

  const task = cron.schedule(config.cronExpression, async () => {
    const startedAt = new Date().toISOString()

    try {
      let result: { ok: boolean; stats?: Record<string, unknown> }

      if (config.id === 'import-history') {
        const importResult = await importExecutionHistory()
        result = {
          ok: importResult.errors.length === 0,
          stats: {
            totalJobsScanned: importResult.totalJobsScanned,
            totalRunsImported: importResult.totalRunsImported,
            totalPipelinesScanned: importResult.totalPipelinesScanned,
            totalPipelineEventsImported: importResult.totalPipelineEventsImported,
          },
        }
      } else if (config.id === 'crawler-scan') {
        const report = await runCrawlerScan()
        result = {
          ok: true,
          stats: {
            scope: report.scope,
            summary: report.summary,
            durationMs: report.durationMs,
          },
        }
      } else {
        result = { ok: false, stats: { message: 'Unknown schedule type' } }
      }

      recordPulseEvent({
        type: 'cron_job_executed',
        source: 'analytics-scheduler',
        payload: {
          scheduleId: config.id,
          scheduleName: config.name,
          startedAt,
          completedAt: new Date().toISOString(),
          result,
        },
        metadata: {
          tool_name: `scheduler:${config.id}`,
          execution_mode: 'scheduled',
          success: result.ok,
        },
      })

      // Update last run in state
      schedulesState = await loadSchedules()
      const schedule = schedulesState.schedules.find((s) => s.id === config.id)
      if (schedule) {
        schedule.lastRunAt = new Date().toISOString()
        schedule.lastRunResult = { ok: result.ok, stats: result.stats }
        await saveSchedules(schedulesState)
      }
    } catch (error) {
      recordPulseEvent({
        type: 'cron_job_failed',
        source: 'analytics-scheduler',
        payload: {
          scheduleId: config.id,
          scheduleName: config.name,
          startedAt,
          failedAt: new Date().toISOString(),
          error: error instanceof Error ? error.message : 'Unknown',
        },
        metadata: {
          tool_name: `scheduler:${config.id}`,
          execution_mode: 'scheduled',
          success: false,
        },
      })

      schedulesState = await loadSchedules()
      const schedule = schedulesState.schedules.find((s) => s.id === config.id)
      if (schedule) {
        schedule.lastRunAt = new Date().toISOString()
        schedule.lastRunResult = {
          ok: false,
          message: error instanceof Error ? error.message : 'Unknown error',
        }
        await saveSchedules(schedulesState)
      }
    }
  }, { timezone: 'America/Sao_Paulo' })

  cronJobs.set(config.id, task)
  task.start()
}

export async function initScheduler() {
  schedulesState = await loadSchedules()

  for (const schedule of schedulesState.schedules) {
    if (schedule.enabled) {
      registerCronJob(schedule)
    }
  }
}

export async function getSchedules(): Promise<CronScheduleConfig[]> {
  schedulesState = await loadSchedules()
  return schedulesState.schedules.map((s) => ({
    ...s,
    nextRunAt: s.enabled ? 'calculando...' : undefined,
  }))
}

export async function updateSchedule(
  id: string,
  updates: Partial<Pick<CronScheduleConfig, 'cronExpression' | 'enabled'>>
): Promise<CronScheduleConfig | null> {
  schedulesState = await loadSchedules()
  const schedule = schedulesState.schedules.find((s) => s.id === id)

  if (!schedule) return null

  if (updates.cronExpression !== undefined) {
    if (!cron.validate(updates.cronExpression)) {
      throw new Error('Invalid cron expression')
    }
    schedule.cronExpression = updates.cronExpression
  }

  if (updates.enabled !== undefined) {
    schedule.enabled = updates.enabled

    if (updates.enabled) {
      registerCronJob(schedule)
    } else {
      const job = cronJobs.get(id)
      if (job) {
        job.stop()
        cronJobs.delete(id)
      }
    }
  }

  await saveSchedules(schedulesState)
  return schedule
}

export async function triggerScheduleNow(id: string): Promise<{ ok: boolean; message?: string }> {
  schedulesState = await loadSchedules()
  const schedule = schedulesState.schedules.find((s) => s.id === id)

  if (!schedule) {
    return { ok: false, message: 'Schedule not found' }
  }

  const startedAt = new Date().toISOString()

  try {
    if (id === 'import-history') {
      const result = await importExecutionHistory()
      schedule.lastRunAt = new Date().toISOString()
      schedule.lastRunResult = {
        ok: result.errors.length === 0,
        stats: {
          totalJobsScanned: result.totalJobsScanned,
          totalRunsImported: result.totalRunsImported,
          totalPipelinesScanned: result.totalPipelinesScanned,
          totalPipelineEventsImported: result.totalPipelineEventsImported,
        },
      }
    } else if (id === 'crawler-scan') {
      const report = await runCrawlerScan()
      schedule.lastRunAt = new Date().toISOString()
      schedule.lastRunResult = {
        ok: true,
        stats: {
          scope: report.scope,
          summary: report.summary,
          durationMs: report.durationMs,
        },
      }
    }

    await saveSchedules(schedulesState)

    recordPulseEvent({
      type: 'cron_job_manual_trigger',
      source: 'analytics-scheduler',
      payload: {
        scheduleId: id,
        scheduleName: schedule.name,
        startedAt,
        completedAt: new Date().toISOString(),
        result: schedule.lastRunResult,
      },
      metadata: {
        tool_name: `scheduler:${id}`,
        execution_mode: 'manual',
        success: schedule.lastRunResult?.ok || false,
      },
    })

    return { ok: true }
  } catch (error) {
    schedule.lastRunAt = new Date().toISOString()
    schedule.lastRunResult = {
      ok: false,
      message: error instanceof Error ? error.message : 'Unknown error',
    }
    await saveSchedules(schedulesState)

    return { ok: false, message: error instanceof Error ? error.message : 'Unknown error' }
  }
}
