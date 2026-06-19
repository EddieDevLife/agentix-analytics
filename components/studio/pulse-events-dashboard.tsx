'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Loader2,
  RefreshCw,
  Activity,
  CheckCircle2,
  XCircle,
  Clock,
  BarChart3,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

type PulseEvent = {
  id: string
  type: string
  source: string
  timestamp: string
  payload: Record<string, unknown>
  metadata: {
    tool_id?: string
    tool_name?: string
    execution_mode?: string
    success: boolean
    duration_ms?: number
    error?: string
  }
}

type DatabricksStats = {
  totalCalls: number
  successfulCalls: number
  failedCalls: number
  byToolType: Record<string, { count: number; success: number; failed: number }>
  lastEventAt?: string
}

function TimeAgo({ timestamp }: { timestamp: string }) {
  const now = Date.now()
  const then = new Date(timestamp).getTime()
  const diff = now - then
  const seconds = Math.floor(diff / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (days > 0) return <span className="text-xs text-muted-foreground">{days}d ago</span>
  if (hours > 0) return <span className="text-xs text-muted-foreground">{hours}h ago</span>
  if (minutes > 0) return <span className="text-xs text-muted-foreground">{minutes}m ago</span>
  return <span className="text-xs text-muted-foreground">{seconds}s ago</span>
}

function DurationBadge({ ms }: { ms?: number }) {
  if (!ms) return null
  if (ms < 1000) return <Badge variant="outline" className="text-[10px]">{ms}ms</Badge>
  return <Badge variant="outline" className="text-[10px]">{(ms / 1000).toFixed(1)}s</Badge>
}

function EventRow({ event }: { event: PulseEvent }) {
  const isDatabricks = event.type.startsWith('databricks_')
  const isWorkflow = event.type.startsWith('workflow_')
  const isMcp = event.type.startsWith('mcp_')

  const typeColor = isDatabricks
    ? 'text-blue-300'
    : isWorkflow
      ? 'text-green-300'
      : isMcp
        ? 'text-purple-300'
        : 'text-muted-foreground'

  return (
    <div className="rounded-md border border-border/50 bg-background/50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={cn('font-mono text-xs font-medium', typeColor)}>{event.type}</span>
          {event.metadata.success ? (
            <CheckCircle2 className="h-3.5 w-3.5 text-green-400" />
          ) : (
            <XCircle className="h-3.5 w-3.5 text-red-400" />
          )}
        </div>
        <div className="flex items-center gap-2">
          <DurationBadge ms={event.metadata.duration_ms} />
          <TimeAgo timestamp={event.timestamp} />
        </div>
      </div>
      <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
        <span>Source: {event.source}</span>
        {event.metadata.tool_name && <span>Tool: {event.metadata.tool_name}</span>}
        {event.metadata.execution_mode && <span>Mode: {event.metadata.execution_mode}</span>}
      </div>
      {event.metadata.error && (
        <div className="mt-2 text-xs text-destructive">{event.metadata.error}</div>
      )}
    </div>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
  color,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: React.ReactNode
  color: string
}) {
  return (
    <div className={cn('flex items-center gap-3 rounded-lg border p-3', color)}>
      <Icon className="h-5 w-5" />
      <div>
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="text-lg font-semibold">{value}</div>
      </div>
    </div>
  )
}

export function PulseEventsDashboard() {
  const [events, setEvents] = useState<PulseEvent[]>([])
  const [stats, setStats] = useState<DatabricksStats | null>(null)
  const [loading, setLoading] = useState(false)
  const [filterType, setFilterType] = useState<string>('')

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [eventsResponse, statsResponse] = await Promise.all([
        fetch(
          `/api/pulse/events?action=list&limit=100${filterType ? `&type=${filterType}` : ''}`,
        ),
        fetch('/api/pulse/events?action=stats'),
      ])

      const eventsData = await eventsResponse.json()
      const statsData = await statsResponse.json()

      if (eventsData.ok) setEvents(eventsData.events || [])
      if (statsData.ok) setStats(statsData.stats)
    } catch {
      // Silently fail
    } finally {
      setLoading(false)
    }
  }, [filterType])

  useEffect(() => {
    loadData()
  }, [loadData])

  const databricksEvents = events.filter((e) => e.type.startsWith('databricks_'))
  const workflowEvents = events.filter((e) => e.type.startsWith('workflow_'))
  const mcpEvents = events.filter((e) => e.type.startsWith('mcp_'))

  return (
    <Card className="rounded-lg">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            Pulse Events Dashboard
          </div>
          <Button variant="ghost" size="sm" onClick={loadData} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Stats Row */}
        {stats && (
          <div className="grid gap-3 sm:grid-cols-4">
            <StatCard
              icon={Activity}
              label="Total Databricks Calls"
              value={stats.totalCalls}
              color="border-border bg-card/50"
            />
            <StatCard
              icon={CheckCircle2}
              label="Successful"
              value={stats.successfulCalls}
              color="border-green-500/30 bg-green-500/10"
            />
            <StatCard
              icon={XCircle}
              label="Failed"
              value={stats.failedCalls}
              color="border-red-500/30 bg-red-500/10"
            />
            <StatCard
              icon={Clock}
              label="Last Event"
              value={stats.lastEventAt ? <TimeAgo timestamp={stats.lastEventAt} /> : '—'}
              color="border-border bg-card/50"
            />
          </div>
        )}

        {/* Tool Type Stats */}
        {stats && Object.keys(stats.byToolType).length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-medium">
              <BarChart3 className="h-4 w-4 text-muted-foreground" />
              By Tool Type
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(stats.byToolType).map(([toolType, stat]) => (
                <div
                  key={toolType}
                  className="rounded-md border border-border bg-background/50 p-3 text-xs"
                >
                  <div className="font-medium">{toolType}</div>
                  <div className="mt-1 flex items-center gap-3 text-muted-foreground">
                    <span>Total: {stat.count}</span>
                    <span className="text-green-400">OK: {stat.success}</span>
                    <span className="text-red-400">Fail: {stat.failed}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Events Tabs */}
        <Tabs defaultValue="all" onValueChange={(v) => setFilterType(v === 'all' ? '' : v)}>
          <TabsList>
            <TabsTrigger value="all">All ({events.length})</TabsTrigger>
            <TabsTrigger value="databricks_tool_call">Databricks ({databricksEvents.length})</TabsTrigger>
            <TabsTrigger value="workflow_execute">Workflows ({workflowEvents.length})</TabsTrigger>
            <TabsTrigger value="mcp_tool_call">MCP ({mcpEvents.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="all">
            <ScrollArea className="h-96 rounded-md border border-border bg-background/50 p-3">
              <div className="space-y-2">
                {events.length === 0 && !loading && (
                  <div className="p-6 text-center text-sm text-muted-foreground">
                    No events recorded yet.
                  </div>
                )}
                {events.map((event) => (
                  <EventRow key={event.id} event={event} />
                ))}
              </div>
            </ScrollArea>
          </TabsContent>

          <TabsContent value="databricks_tool_call">
            <ScrollArea className="h-96 rounded-md border border-border bg-background/50 p-3">
              <div className="space-y-2">
                {databricksEvents.map((event) => (
                  <EventRow key={event.id} event={event} />
                ))}
                {databricksEvents.length === 0 && (
                  <div className="p-6 text-center text-sm text-muted-foreground">
                    No Databricks events.
                  </div>
                )}
              </div>
            </ScrollArea>
          </TabsContent>

          <TabsContent value="workflow_execute">
            <ScrollArea className="h-96 rounded-md border border-border bg-background/50 p-3">
              <div className="space-y-2">
                {workflowEvents.map((event) => (
                  <EventRow key={event.id} event={event} />
                ))}
                {workflowEvents.length === 0 && (
                  <div className="p-6 text-center text-sm text-muted-foreground">
                    No workflow events.
                  </div>
                )}
              </div>
            </ScrollArea>
          </TabsContent>

          <TabsContent value="mcp_tool_call">
            <ScrollArea className="h-96 rounded-md border border-border bg-background/50 p-3">
              <div className="space-y-2">
                {mcpEvents.map((event) => (
                  <EventRow key={event.id} event={event} />
                ))}
                {mcpEvents.length === 0 && (
                  <div className="p-6 text-center text-sm text-muted-foreground">
                    No MCP events.
                  </div>
                )}
              </div>
            </ScrollArea>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
