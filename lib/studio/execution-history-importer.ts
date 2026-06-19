import {
  listDatabricksJobs,
  listDatabricksJobRuns,
  listDatabricksPipelines,
  getDatabricksConnectionStatus,
} from '@/lib/databricks/client'
import { recordPulseEvent } from '@/lib/pulse/events'
import type { RunInfo, PipelineStatus } from '@/lib/databricks/types'

export type ImportResult = {
  totalJobsScanned: number
  totalRunsImported: number
  totalPipelinesScanned: number
  totalPipelineEventsImported: number
  errors: string[]
  importedAt: string
}

function runToPulsePayload(run: RunInfo, jobName?: string) {
  return {
    runId: run.run_id,
    jobId: run.job_id,
    jobName: jobName || `job_${run.job_id}`,
    lifeCycleState: run.state.life_cycle_state,
    resultState: run.state.result_state,
    trigger: run.trigger,
    start_time: run.start_time,
    end_time: run.end_time,
    setup_duration: run.setup_duration,
    execution_duration: run.execution_duration,
    tasksCount: run.tasks?.length || 0,
    taskStates: run.tasks?.map((t) => ({
      key: t.task_key,
      lifeCycleState: t.state.life_cycle_state,
      resultState: t.state.result_state,
    })) || [],
  }
}

function pipelineToPulsePayload(pipeline: PipelineStatus) {
  return {
    pipelineId: pipeline.pipeline_id,
    name: pipeline.name,
    state: pipeline.state,
    health: pipeline.health,
    lastModified: pipeline.last_modified,
    clusterId: pipeline.cluster_id,
    creatorUserName: pipeline.creator_user_name,
  }
}

export async function importExecutionHistory(limitPerJob = 20): Promise<ImportResult> {
  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    return {
      totalJobsScanned: 0,
      totalRunsImported: 0,
      totalPipelinesScanned: 0,
      totalPipelineEventsImported: 0,
      errors: ['Databricks not configured.'],
      importedAt: new Date().toISOString(),
    }
  }

  const errors: string[] = []
  let totalRunsImported = 0
  let totalPipelineEventsImported = 0

  // Import job runs
  const jobsResult = await listDatabricksJobs(100)
  const totalJobsScanned = jobsResult.jobs?.length || 0

  if (jobsResult.ok && jobsResult.jobs) {
    for (const job of jobsResult.jobs) {
      try {
        const runsResult = await listDatabricksJobRuns(job.job_id, limitPerJob)
        if (runsResult.ok && runsResult.runs) {
          for (const run of runsResult.runs) {
            const payload = runToPulsePayload(run, job.name)

            recordPulseEvent({
              type: run.state.result_state === 'SUCCESS'
                ? 'workflow_execute'
                : run.state.result_state === 'FAILED'
                  ? 'databricks_job_run'
                  : 'databricks_tool_call',
              source: 'analytics-execution-history-importer',
              payload,
              metadata: {
                tool_id: `databricks_job:${job.job_id}`,
                tool_name: job.name || `job_${job.job_id}`,
                execution_mode: 'executed',
                success: run.state.result_state === 'SUCCESS',
                duration_ms: (run.setup_duration || 0) + (run.execution_duration || 0),
                error: run.state.state_message || undefined,
              },
            })

            totalRunsImported++
          }
        }
      } catch (error) {
        errors.push(`Failed to import runs for job ${job.job_id}: ${error instanceof Error ? error.message : 'Unknown'}`)
      }
    }
  }

  // Import pipeline states
  const pipelinesResult = await listDatabricksPipelines(50)
  const totalPipelinesScanned = pipelinesResult.pipelines?.length || 0

  if (pipelinesResult.ok && pipelinesResult.pipelines) {
    for (const pipeline of pipelinesResult.pipelines) {
      try {
        const payload = pipelineToPulsePayload(pipeline)

        recordPulseEvent({
          type: 'databricks_tool_call',
          source: 'analytics-execution-history-importer',
          payload,
          metadata: {
            tool_id: `databricks_pipeline:${pipeline.pipeline_id}`,
            tool_name: pipeline.name,
            execution_mode: 'executed',
            success: pipeline.health === 'HEALTHY',
            error: pipeline.health === 'UNHEALTHY' ? `Pipeline unhealthy: ${pipeline.state}` : undefined,
          },
        })

        totalPipelineEventsImported++
      } catch (error) {
        errors.push(`Failed to import pipeline ${pipeline.pipeline_id}: ${error instanceof Error ? error.message : 'Unknown'}`)
      }
    }
  }

  return {
    totalJobsScanned,
    totalRunsImported,
    totalPipelinesScanned,
    totalPipelineEventsImported,
    errors,
    importedAt: new Date().toISOString(),
  }
}
