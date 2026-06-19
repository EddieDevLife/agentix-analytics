'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Clock,
  Loader2,
  Play,
  RefreshCw,
  Square,
  Timer,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Eye,
  ExternalLink,
  ChevronRight,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import type {
  JobInfo,
  RunInfo,
  PipelineStatus,
  PipelineInfo,
  PipelineUpdate,
  JobLifeCycleState,
  JobResultState,
  PipelineState,
  PipelineHealth,
  PipelineUpdateState,
} from '@/lib/databricks/types'

type LifeCycleBadgeProps = { state: JobLifeCycleState | PipelineState }
type ResultStateBadgeProps = { state: JobResultState | PipelineUpdateState }

const stateColors: Record<string, string> = {
  PENDING: 'bg-gray-500/15 text-gray-300 border-gray-500/30',
  RUNNING: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  TERMINATING: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30',
  TERMINATED: 'bg-gray-500/15 text-gray-300 border-gray-500/30',
  SKIPPED: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  INTERNAL_ERROR: 'bg-red-500/15 text-red-300 border-red-500/30',
  SUCCESS: 'bg-green-500/15 text-green-300 border-green-500/30',
  FAILED: 'bg-red-500/15 text-red-300 border-red-500/30',
  TIMEDOUT: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  CANCELED: 'bg-gray-500/15 text-gray-300 border-gray-500/30',
  IDLE: 'bg-gray-500/15 text-gray-300 border-gray-500/30',
  RECOVERING: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30',
  STOPPING: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30',
  DEGRADED: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  DELETED: 'bg-gray-500/15 text-gray-300 border-gray-500/30',
  FIXING: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  STARTING: 'bg-green-500/15 text-green-300 border-green-500/30',
  RESETTING: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  HEALTHY: 'bg-green-500/15 text-green-300 border-green-500/30',
  UNHEALTHY: 'bg-red-500/15 text-red-300 border-red-500/30',
  QUEUED: 'bg-gray-500/15 text-gray-300 border-gray-500/30',
  WAITING_FOR_RESOURCES: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30',
  INITIALIZING: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  SETTING_UP_TABLES: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  IMPORTING: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  COMPLETED: 'bg-green-500/15 text-green-300 border-green-500/30',
}

function LifeCycleBadge({ state }: LifeCycleBadgeProps) {
  return (
    <Badge variant="outline" className={cn('text-[10px] font-mono', stateColors[state] || 'bg-muted/50 text-muted-foreground')}>
      {state.replace(/_/g, ' ')}
    </Badge>
  )
}

function ResultStateBadge({ state }: ResultStateBadgeProps) {
  return (
    <Badge variant="outline" className={cn('text-[10px] font-mono', stateColors[state] || 'bg-muted/50 text-muted-foreground')}>
      {state.replace(/_/g, ' ')}
    </Badge>
  )
}

function HealthBadge({ health }: { health: PipelineHealth }) {
  const Icon = health === 'HEALTHY' ? CheckCircle2 : health === 'UNHEALTHY' ? XCircle : AlertTriangle
  const color = health === 'HEALTHY' ? 'text-green-400' : health === 'UNHEALTHY' ? 'text-red-400' : 'text-yellow-400'

  return (
    <div className="flex items-center gap-1.5">
      <Icon className={cn('h-4 w-4', color)} />
      <span className="text-xs">{health}</span>
    </div>
  )
}

function DurationDisplay({ setupMs, executionMs }: { setupMs?: number; executionMs?: number }) {
  const totalMs = (setupMs || 0) + (executionMs || 0)
  const seconds = Math.floor(totalMs / 1000)
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = seconds % 60

  if (minutes > 0) {
    return <span className="text-xs text-muted-foreground">{minutes}m {remainingSeconds}s</span>
  }
  return <span className="text-xs text-muted-foreground">{seconds}s</span>
}

function TimeAgo({ timestamp }: { timestamp?: number }) {
  if (!timestamp) return <span className="text-xs text-muted-foreground">—</span>

  const now = Date.now()
  const diff = now - timestamp
  const minutes = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)

  let text: string
  if (days > 0) text = `${days}d ago`
  else if (hours > 0) text = `${hours}h ago`
  else if (minutes > 0) text = `${minutes}m ago`
  else text = 'just now'

  return <span className="text-xs text-muted-foreground">{text}</span>
}

function JobRunsList({ runs, onRunClick }: { runs: RunInfo[]; onRunClick: (run: RunInfo) => void }) {
  if (runs.length === 0) {
    return <div className="p-4 text-center text-sm text-muted-foreground">No runs found.</div>
  }

  return (
    <div className="space-y-2">
      {runs.slice(0, 20).map((run) => (
        <button
          key={run.run_id}
          type="button"
          className="w-full rounded-md border border-border bg-background/50 p-3 text-left hover:bg-accent/30 transition-colors"
          onClick={() => onRunClick(run)}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="text-sm font-medium">Run #{run.run_id}</span>
              <LifeCycleBadge state={run.state.life_cycle_state} />
              {run.state.result_state && <ResultStateBadge state={run.state.result_state} />}
            </div>
            <TimeAgo timestamp={run.start_time} />
          </div>
          <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
            <DurationDisplay setupMs={run.setup_duration} executionMs={run.execution_duration} />
            {run.trigger && <span>Trigger: {run.trigger}</span>}
            {run.run_page_url && (
              <a
                href={run.run_page_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-primary hover:underline"
                onClick={(e) => e.stopPropagation()}
              >
                <ExternalLink className="h-3 w-3" />
                Open in Databricks
              </a>
            )}
          </div>
          {run.tasks && run.tasks.length > 0 && (
            <div className="mt-2 space-y-1">
              {run.tasks.slice(0, 5).map((task) => (
                <div key={task.task_key} className="flex items-center gap-2 text-xs">
                  <ChevronRight className="h-3 w-3 text-muted-foreground" />
                  <span className="font-mono">{task.task_key}</span>
                  <LifeCycleBadge state={task.state.life_cycle_state} />
                  {task.state.result_state && <ResultStateBadge state={task.state.result_state} />}
                </div>
              ))}
            </div>
          )}
        </button>
      ))}
    </div>
  )
}

function PipelineUpdatesList({ updates }: { updates: PipelineUpdate[] }) {
  if (updates.length === 0) {
    return <div className="p-4 text-center text-sm text-muted-foreground">No updates found.</div>
  }

  return (
    <div className="space-y-2">
      {updates.slice(0, 20).map((update) => (
        <div
          key={update.update_id}
          className="rounded-md border border-border bg-background/50 p-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Timer className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="text-sm font-medium">Update {update.update_id.slice(0, 8)}</span>
              <ResultStateBadge state={update.state} />
            </div>
            <TimeAgo timestamp={update.creation_time} />
          </div>
          {update.trigger?.full_refresh && (
            <Badge variant="outline" className="mt-2 text-[10px]">Full Refresh</Badge>
          )}
          {update.error && (
            <div className="mt-2 text-xs text-destructive">{update.error}</div>
          )}
        </div>
      ))}
    </div>
  )
}

export function JobsAndPipelinesMonitor() {
  const [jobs, setJobs] = useState<JobInfo[]>([])
  const [jobRuns, setJobRuns] = useState<RunInfo[]>([])
  const [pipelines, setPipelines] = useState<PipelineStatus[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedJob, setSelectedJob] = useState<JobInfo | null>(null)
  const [selectedPipeline, setSelectedPipeline] = useState<PipelineStatus | null>(null)
  const [pipelineUpdates, setPipelineUpdates] = useState<PipelineUpdate[]>([])
  const [pipelineDetails, setPipelineDetails] = useState<PipelineInfo | null>(null)
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [jobsResponse, runsResponse, pipelinesResponse] = await Promise.all([
        fetch('/api/databricks/jobs?action=list'),
        fetch('/api/databricks/jobs?action=runs&limit=25'),
        fetch('/api/databricks/pipelines?action=list'),
      ])

      const jobsData = await jobsResponse.json()
      const runsData = await runsResponse.json()
      const pipelinesData = await pipelinesResponse.json()

      if (jobsData.ok) setJobs(jobsData.jobs || [])
      else if (jobsData.error) setError((prev) => prev ? prev : `Jobs: ${jobsData.error}`)

      if (runsData.ok) setJobRuns(runsData.runs || [])

      if (pipelinesData.ok) setPipelines(pipelinesData.pipelines || [])
      else if (pipelinesData.error && !error) setError(`Pipelines: ${pipelinesData.error}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const loadPipelineDetails = useCallback(async (pipelineId: string) => {
    try {
      const response = await fetch(`/api/databricks/pipelines?action=get&pipelineId=${pipelineId}`)
      const data = await response.json()
      if (data.ok) {
        setPipelineDetails(data.pipeline)
        const updatesResponse = await fetch(
          `/api/databricks/pipelines?action=updates&pipelineId=${pipelineId}&maxResults=15`,
        )
        const updatesData = await updatesResponse.json()
        if (updatesData.ok) setPipelineUpdates(updatesData.updates || [])
      }
    } catch {
      // Silently fail
    }
  }, [])

  const selectPipeline = useCallback(async (pipeline: PipelineStatus) => {
    setSelectedPipeline(pipeline)
    setSelectedJob(null)
    await loadPipelineDetails(pipeline.pipeline_id)
  }, [loadPipelineDetails])

  const selectJob = useCallback((job: JobInfo) => {
    setSelectedJob(job)
    setSelectedPipeline(null)
  }, [])

  const startPipeline = useCallback(async (pipelineId: string) => {
    setActionLoading(pipelineId)
    try {
      const response = await fetch('/api/databricks/pipelines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'start', pipelineId }),
      })
      const data = await response.json()
      if (data.ok) await loadData()
    } finally {
      setActionLoading(null)
    }
  }, [loadData])

  const stopPipeline = useCallback(async (pipelineId: string) => {
    setActionLoading(pipelineId)
    try {
      const response = await fetch('/api/databricks/pipelines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'stop', pipelineId }),
      })
      const data = await response.json()
      if (data.ok) await loadData()
    } finally {
      setActionLoading(null)
    }
  }, [loadData])

  const runJob = useCallback(async (jobId: number) => {
    setActionLoading(`job-${jobId}`)
    try {
      const response = await fetch('/api/databricks/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'run-now', jobId }),
      })
      const data = await response.json()
      if (data.ok) await loadData()
    } finally {
      setActionLoading(null)
    }
  }, [loadData])

  return (
    <Card className="rounded-lg">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-primary" />
            Jobs & Pipelines Monitor
          </div>
          <Button variant="ghost" size="sm" onClick={loadData} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {error && (
          <div className="mb-3 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            {error}
          </div>
        )}

        <Tabs defaultValue="jobs" className="space-y-4">
          <TabsList>
            <TabsTrigger value="jobs">Jobs ({jobs.length})</TabsTrigger>
            <TabsTrigger value="runs">Recent Runs ({jobRuns.length})</TabsTrigger>
            <TabsTrigger value="pipelines">Pipelines ({pipelines.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="jobs">
            <div className="grid gap-3 lg:grid-cols-2">
              <ScrollArea className="h-[500px] rounded-md border border-border bg-background/50 p-2">
                {jobs.length === 0 && !loading && (
                  <div className="p-4 text-center text-sm text-muted-foreground">
                    No jobs found. Check Databricks connection.
                  </div>
                )}
                {jobs.map((job) => (
                  <button
                    key={job.job_id}
                    type="button"
                    className={cn(
                      'w-full rounded-md border border-border/50 bg-background/50 p-3 text-left hover:bg-accent/30 transition-colors mb-2',
                      selectedJob?.job_id === job.job_id && 'border-primary/50 bg-accent/30',
                    )}
                    onClick={() => selectJob(job)}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium truncate">{job.name}</span>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0"
                        onClick={(e) => {
                          e.stopPropagation()
                          runJob(job.job_id)
                        }}
                        disabled={actionLoading === `job-${job.job_id}`}
                      >
                        {actionLoading === `job-${job.job_id}` ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Play className="h-3 w-3" />
                        )}
                      </Button>
                    </div>
                    {job.description && (
                      <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{job.description}</p>
                    )}
                    <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                      <span>ID: {job.job_id}</span>
                      {job.schedule && (
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          Scheduled
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </ScrollArea>

              <ScrollArea className="h-[500px] rounded-md border border-border bg-background/50">
                {selectedJob ? (
                  <div className="p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-primary" />
                      <h3 className="font-semibold">{selectedJob.name}</h3>
                    </div>
                    {selectedJob.description && (
                      <p className="text-sm text-muted-foreground">{selectedJob.description}</p>
                    )}
                    <div className="space-y-2 text-xs text-muted-foreground">
                      <div><span className="font-medium">Job ID:</span> {selectedJob.job_id}</div>
                      {selectedJob.creator_user_name && (
                        <div><span className="font-medium">Created by:</span> {selectedJob.creator_user_name}</div>
                      )}
                      {selectedJob.run_as?.user_name && (
                        <div><span className="font-medium">Run as:</span> {selectedJob.run_as.user_name}</div>
                      )}
                      {selectedJob.max_concurrent_runs && (
                        <div><span className="font-medium">Max concurrent:</span> {selectedJob.max_concurrent_runs}</div>
                      )}
                      {selectedJob.timeout_seconds && (
                        <div><span className="font-medium">Timeout:</span> {selectedJob.timeout_seconds}s</div>
                      )}
                    </div>
                    {selectedJob.tasks && selectedJob.tasks.length > 0 && (
                      <div className="space-y-1">
                        <h4 className="text-xs font-medium">Tasks ({selectedJob.tasks.length})</h4>
                        {selectedJob.tasks.map((task) => (
                          <div key={task.task_key} className="rounded-md border border-border/50 bg-background/50 p-2 text-xs">
                            <div className="font-medium">{task.task_key}</div>
                            {task.description && <div className="text-muted-foreground">{task.description}</div>}
                            {task.spark_python_task && (
                              <div className="font-mono text-[10px] text-muted-foreground mt-1">
                                Python: {task.spark_python_task.python_file}
                              </div>
                            )}
                            {task.notebook_task && (
                              <div className="font-mono text-[10px] text-muted-foreground mt-1">
                                Notebook: {task.notebook_task.notebook_path}
                              </div>
                            )}
                            {task.sql_task?.query && (
                              <div className="font-mono text-[10px] text-muted-foreground mt-1">
                                SQL Query
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-32 text-center">
                    <Eye className="h-8 w-8 text-muted-foreground/50" />
                    <p className="mt-2 text-sm text-muted-foreground">Select a job to view details</p>
                  </div>
                )}
              </ScrollArea>
            </div>
          </TabsContent>

          <TabsContent value="runs">
            <ScrollArea className="h-[500px] rounded-md border border-border bg-background/50 p-3">
              <JobRunsList runs={jobRuns} onRunClick={() => {}} />
            </ScrollArea>
          </TabsContent>

          <TabsContent value="pipelines">
            <div className="grid gap-3 lg:grid-cols-2">
              <ScrollArea className="h-[500px] rounded-md border border-border bg-background/50 p-2">
                {pipelines.length === 0 && !loading && (
                  <div className="p-4 text-center text-sm text-muted-foreground">
                    No pipelines found. Check Databricks connection.
                  </div>
                )}
                {pipelines.map((pipeline) => (
                  <button
                    key={pipeline.pipeline_id}
                    type="button"
                    className={cn(
                      'w-full rounded-md border border-border/50 bg-background/50 p-3 text-left hover:bg-accent/30 transition-colors mb-2',
                      selectedPipeline?.pipeline_id === pipeline.pipeline_id && 'border-primary/50 bg-accent/30',
                    )}
                    onClick={() => selectPipeline(pipeline)}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium truncate">{pipeline.name}</span>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 w-6 p-0 text-green-400 hover:text-green-300"
                          onClick={(e) => {
                            e.stopPropagation()
                            startPipeline(pipeline.pipeline_id)
                          }}
                          disabled={actionLoading === pipeline.pipeline_id || pipeline.state === 'RUNNING'}
                        >
                          {actionLoading === pipeline.pipeline_id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Play className="h-3 w-3" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 w-6 p-0 text-red-400 hover:text-red-300"
                          onClick={(e) => {
                            e.stopPropagation()
                            stopPipeline(pipeline.pipeline_id)
                          }}
                          disabled={actionLoading === pipeline.pipeline_id || pipeline.state !== 'RUNNING'}
                        >
                          <Square className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center gap-3 text-xs">
                      <LifeCycleBadge state={pipeline.state} />
                      <HealthBadge health={pipeline.health} />
                      <TimeAgo timestamp={pipeline.last_modified} />
                    </div>
                  </button>
                ))}
              </ScrollArea>

              <ScrollArea className="h-[500px] rounded-md border border-border bg-background/50">
                {selectedPipeline && pipelineDetails ? (
                  <div className="p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <Timer className="h-4 w-4 text-primary" />
                      <h3 className="font-semibold">{pipelineDetails.name}</h3>
                    </div>
                    <div className="flex items-center gap-3">
                      <LifeCycleBadge state={pipelineDetails.state} />
                      <HealthBadge health={pipelineDetails.health} />
                    </div>
                    <div className="space-y-2 text-xs text-muted-foreground">
                      <div><span className="font-medium">Pipeline ID:</span> {pipelineDetails.pipeline_id}</div>
                      {pipelineDetails.creator_user_name && (
                        <div><span className="font-medium">Created by:</span> {pipelineDetails.creator_user_name}</div>
                      )}
                      {pipelineDetails.catalog && (
                        <div><span className="font-medium">Catalog:</span> {pipelineDetails.catalog}</div>
                      )}
                      {pipelineDetails.target && (
                        <div><span className="font-medium">Target:</span> {pipelineDetails.target}</div>
                      )}
                      {pipelineDetails.storage && (
                        <div><span className="font-medium">Storage:</span> {pipelineDetails.storage}</div>
                      )}
                      {pipelineDetails.continuous && <div><span className="font-medium">Continuous:</span> Yes</div>}
                      {pipelineDetails.development && <div><span className="font-medium">Development:</span> Yes</div>}
                      {pipelineDetails.serverless && <div><span className="font-medium">Serverless:</span> Yes</div>}
                      {pipelineDetails.photon && <div><span className="font-medium">Photon:</span> Yes</div>}
                      {pipelineDetails.configuration && Object.keys(pipelineDetails.configuration).length > 0 && (
                        <div>
                          <span className="font-medium">Configuration:</span>
                          <pre className="mt-1 max-h-24 overflow-auto rounded bg-[#0a0a0a] p-2 text-[10px] font-mono">
                            {JSON.stringify(pipelineDetails.configuration, null, 2)}
                          </pre>
                        </div>
                      )}
                    </div>
                    {pipelineUpdates.length > 0 && (
                      <div className="space-y-1">
                        <h4 className="text-xs font-medium">Recent Updates</h4>
                        <PipelineUpdatesList updates={pipelineUpdates} />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-32 text-center">
                    <Eye className="h-8 w-8 text-muted-foreground/50" />
                    <p className="mt-2 text-sm text-muted-foreground">Select a pipeline to view details</p>
                  </div>
                )}
              </ScrollArea>
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
