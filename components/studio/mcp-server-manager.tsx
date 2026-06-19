'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Loader2,
  Play,
  Square,
  RefreshCw,
  Terminal,
  Activity,
  Clock,
  AlertTriangle,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'

type McpSession = {
  serverId: string
  serverName: string
  transport: string
  state: 'stopped' | 'starting' | 'running' | 'error'
  toolsCount: number
  resourcesCount: number
  promptsCount: number
  lastError: string | null
  uptime: number | null
  serverInfo: { name: string; version: string } | null
}

function UptimeDisplay({ ms }: { ms: number | null }) {
  if (!ms) return <span className="text-xs text-muted-foreground">—</span>

  const seconds = Math.floor(ms / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)

  if (hours > 0) return <span className="text-xs text-muted-foreground">{hours}h {minutes % 60}m</span>
  if (minutes > 0) return <span className="text-xs text-muted-foreground">{minutes}m {seconds % 60}s</span>
  return <span className="text-xs text-muted-foreground">{seconds}s</span>
}

function StateBadge({ state }: { state: McpSession['state'] }) {
  const variants: Record<McpSession['state'], string> = {
    stopped: 'bg-gray-500/15 text-gray-300 border-gray-500/30',
    starting: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
    running: 'bg-green-500/15 text-green-300 border-green-500/30',
    error: 'bg-red-500/15 text-red-300 border-red-500/30',
  }

  return (
    <Badge variant="outline" className={cn('text-[10px] font-mono', variants[state])}>
      {state}
    </Badge>
  )
}

export function McpServerManager() {
  const [sessions, setSessions] = useState<McpSession[]>([])
  const [loading, setLoading] = useState(false)
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  const loadSessions = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/mcp/servers?action=sessions')
      const data = await response.json()
      if (data.ok) setSessions(data.sessions || [])
    } catch {
      // Silently fail
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSessions()
  }, [loadSessions])

  const startServer = useCallback(async (serverId: string) => {
    setActionLoading(serverId)
    try {
      const response = await fetch('/api/mcp/servers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'start', serverId }),
      })
      const data = await response.json()
      if (data.ok) await loadSessions()
    } finally {
      setActionLoading(null)
    }
  }, [loadSessions])

  const stopServer = useCallback(async (serverId: string) => {
    setActionLoading(serverId)
    try {
      const response = await fetch('/api/mcp/servers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'stop', serverId }),
      })
      const data = await response.json()
      if (data.ok) await loadSessions()
    } finally {
      setActionLoading(null)
    }
  }, [loadSessions])

  const stdioServers = sessions.filter((s) => s.transport === 'stdio')

  if (stdioServers.length === 0) {
    return (
      <Card className="rounded-lg">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center justify-between text-base">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-primary" />
              MCP stdio Server Manager
            </div>
            <Button variant="ghost" size="sm" onClick={loadSessions} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            </Button>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="p-6 text-center text-sm text-muted-foreground">
            No stdio MCP servers registered. Add one via the Playground MCP Registry.
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="rounded-lg">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-primary" />
            MCP stdio Server Manager
          </div>
          <Button variant="ghost" size="sm" onClick={loadSessions} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-80">
          <div className="space-y-3">
            {stdioServers.map((server) => (
              <div
                key={server.serverId}
                className="rounded-lg border border-border bg-card/50 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Terminal className="h-4 w-4 text-muted-foreground" />
                      <span className="font-semibold text-sm">{server.serverName}</span>
                      <StateBadge state={server.state} />
                    </div>
                    <div className="text-xs text-muted-foreground">{server.serverId}</div>
                    {server.serverInfo && (
                      <div className="text-xs text-muted-foreground">
                        {server.serverInfo.name} v{server.serverInfo.version}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {server.state === 'stopped' || server.state === 'error' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => startServer(server.serverId)}
                        disabled={actionLoading === server.serverId}
                      >
                        {actionLoading === server.serverId ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Play className="h-4 w-4" />
                        )}
                        Start
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => stopServer(server.serverId)}
                        disabled={actionLoading === server.serverId}
                      >
                        {actionLoading === server.serverId ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                        Stop
                      </Button>
                    )}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  <StatItem icon={Activity} label="Tools" value={server.toolsCount} />
                  <StatItem icon={Terminal} label="Resources" value={server.resourcesCount} />
                  <StatItem icon={Clock} label="Prompts" value={server.promptsCount} />
                  <StatItem icon={Clock} label="Uptime" value={<UptimeDisplay ms={server.uptime} />} />
                </div>

                {server.lastError && (
                  <div className="mt-3 flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive">
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    <span className="truncate">{server.lastError}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  )
}

function StatItem({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-border/50 bg-background/50 p-2">
      <Icon className="h-3.5 w-3.5 text-muted-foreground" />
      <div>
        <div className="text-[10px] text-muted-foreground">{label}</div>
        <div className="font-medium">{value}</div>
      </div>
    </div>
  )
}
