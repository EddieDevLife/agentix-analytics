'use client'

import React, { useCallback, useEffect, useState } from 'react'
import {
  Loader2,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Eye,
  Shield,
  FileText,
  Activity,
  ArrowRight,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

type HealthIssue = {
  id: string
  type: string
  severity: 'low' | 'medium' | 'high' | 'critical'
  title: string
  description: string
  affectedEntity: string
  entityType: string
  recommendation: string
}

type HealthSummary = {
  totalTables: number
  totalSchemas: number
  totalJobs: number
  totalPipelines: number
  totalVolumes: number
  totalIssues: number
  criticalIssues: number
  highIssues: number
  mediumIssues: number
  lowIssues: number
  healthScore: number
}

type DataHealthReport = {
  generatedAt: string
  connectionStatus: boolean
  summary: HealthSummary
  issues: HealthIssue[]
  byCategory: Record<string, { count: number; issues: HealthIssue[] }>
}

function SeverityBadge({ severity }: { severity: HealthIssue['severity'] }) {
  const variants: Record<HealthIssue['severity'], string> = {
    critical: 'bg-red-500/20 text-red-300 border-red-500/40',
    high: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
    medium: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40',
    low: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
  }

  return (
    <Badge variant="outline" className={cn('text-[10px] font-mono', variants[severity])}>
      {severity}
    </Badge>
  )
}

function HealthScoreCircle({ score }: { score: number }) {
  const color = score >= 80 ? 'text-green-400' : score >= 60 ? 'text-yellow-400' : score >= 40 ? 'text-orange-400' : 'text-red-400'
  const bgColor = score >= 80 ? 'border-green-500/30' : score >= 60 ? 'border-yellow-500/30' : score >= 40 ? 'border-orange-500/30' : 'border-red-500/30'

  return (
    <div className={cn('flex h-28 w-28 flex-col items-center justify-center rounded-full border-4', bgColor)}>
      <span className={cn('text-3xl font-bold', color)}>{score}</span>
      <span className="text-xs text-muted-foreground">/ 100</span>
    </div>
  )
}

function IssueCard({ issue }: { issue: HealthIssue }) {
  const [expanded, setExpanded] = useState(false)

  const entityIcon = issue.entityType === 'table' ? FileText : issue.entityType === 'job' ? Activity : issue.entityType === 'pipeline' ? Shield : null

  return (
    <div
      className="cursor-pointer rounded-md border border-border bg-background/50 p-3 transition-colors hover:bg-accent/30"
      onClick={() => setExpanded(!expanded)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          <SeverityBadge severity={issue.severity} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              {entityIcon && React.createElement(entityIcon, { className: 'h-3.5 w-3.5 shrink-0 text-muted-foreground' })}
              <span className="truncate text-sm font-medium">{issue.title}</span>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              Affected: <span className="font-mono">{issue.affectedEntity}</span>
            </div>
          </div>
        </div>
        <ArrowRight className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', expanded && 'rotate-90')} />
      </div>

      {expanded && (
        <div className="mt-3 space-y-3 border-t border-border/50 pt-3">
          <div className="text-xs text-muted-foreground">{issue.description}</div>
          <div className="rounded-md border border-green-500/20 bg-green-500/10 p-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-green-300">
              <CheckCircle2 className="h-3 w-3" />
              Recomendacao
            </div>
            <div className="mt-1 text-xs text-green-200/80">{issue.recommendation}</div>
          </div>
        </div>
      )}
    </div>
  )
}

export function DataHealthReportView() {
  const [report, setReport] = useState<DataHealthReport | null>(null)
  const [loading, setLoading] = useState(false)
  const [filter, setFilter] = useState<string>('all')

  const loadReport = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/studio/health-report')
      const data = await response.json()
      if (data.ok) setReport(data.report)
    } catch {
      // Silently fail
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadReport()
  }, [loadReport])

  const filteredIssues = filter === 'all'
    ? report?.issues || []
    : (report?.issues || []).filter((i) => i.severity === filter)

  const categoryKeys = report ? Object.keys(report.byCategory) : []

  if (!report && !loading) {
    return (
      <Card className="rounded-lg">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center justify-between text-base">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-primary" />
              Data Health Report
            </div>
            <Button variant="ghost" size="sm" onClick={loadReport} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            </Button>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="p-6 text-center text-sm text-muted-foreground">
            Click refresh to generate the health report.
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!report) return null

  return (
    <Card className="rounded-lg">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            Data Health Report
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              Gerado em {new Date(report.generatedAt).toLocaleString()}
            </span>
            <Button variant="ghost" size="sm" onClick={loadReport} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            </Button>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Health Score + Summary */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <HealthScoreCircle score={report.summary.healthScore} />

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <StatItem
              icon={FileText}
              label="Tables"
              value={report.summary.totalTables}
            />
            <StatItem
              icon={Activity}
              label="Jobs"
              value={report.summary.totalJobs}
            />
            <StatItem
              icon={Shield}
              label="Pipelines"
              value={report.summary.totalPipelines}
            />
            <StatItem
              icon={AlertTriangle}
              label="Total Issues"
              value={report.summary.totalIssues}
              color={report.summary.totalIssues > 0 ? 'text-amber-400' : 'text-muted-foreground'}
            />
            <StatItem
              icon={XCircle}
              label="Critical"
              value={report.summary.criticalIssues}
              color={report.summary.criticalIssues > 0 ? 'text-red-400' : 'text-muted-foreground'}
            />
          </div>
        </div>

        {/* Severity Summary */}
        <div className="grid gap-3 sm:grid-cols-4">
          <SummaryBadge
            icon={XCircle}
            label="Critical"
            count={report.summary.criticalIssues}
            color="border-red-500/30 bg-red-500/10 text-red-300"
          />
          <SummaryBadge
            icon={AlertTriangle}
            label="High"
            count={report.summary.highIssues}
            color="border-orange-500/30 bg-orange-500/10 text-orange-300"
          />
          <SummaryBadge
            icon={Eye}
            label="Medium"
            count={report.summary.mediumIssues}
            color="border-yellow-500/30 bg-yellow-500/10 text-yellow-300"
          />
          <SummaryBadge
            icon={CheckCircle2}
            label="Low"
            count={report.summary.lowIssues}
            color="border-blue-500/30 bg-blue-500/10 text-blue-300"
          />
        </div>

        {/* Issues */}
        <Tabs defaultValue="all" onValueChange={(v) => setFilter(v)}>
          <div className="flex items-center justify-between">
            <TabsList>
              <TabsTrigger value="all">All ({report.issues.length})</TabsTrigger>
              <TabsTrigger value="critical">Critical ({report.summary.criticalIssues})</TabsTrigger>
              <TabsTrigger value="high">High ({report.summary.highIssues})</TabsTrigger>
              <TabsTrigger value="medium">Medium ({report.summary.mediumIssues})</TabsTrigger>
              <TabsTrigger value="low">Low ({report.summary.lowIssues})</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="all">
            <ScrollArea className="h-96 rounded-md border border-border bg-background/50 p-3">
              <div className="space-y-2">
                {filteredIssues.length === 0 && (
                  <div className="p-6 text-center text-sm text-muted-foreground">
                    No issues found. Your data infrastructure looks healthy!
                  </div>
                )}
                {filteredIssues.map((issue) => (
                  <IssueCard key={issue.id} issue={issue} />
                ))}
              </div>
            </ScrollArea>
          </TabsContent>

          {['critical', 'high', 'medium', 'low'].map((severity) => (
            <TabsContent key={severity} value={severity}>
              <ScrollArea className="h-96 rounded-md border border-border bg-background/50 p-3">
                <div className="space-y-2">
                  {filteredIssues.length === 0 && (
                    <div className="p-6 text-center text-sm text-muted-foreground">
                      No {severity} severity issues.
                    </div>
                  )}
                  {filteredIssues.map((issue) => (
                    <IssueCard key={issue.id} issue={issue} />
                  ))}
                </div>
              </ScrollArea>
            </TabsContent>
          ))}
        </Tabs>

        {/* By Category */}
        {categoryKeys.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-medium">Issues by Category</h3>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {categoryKeys.map((category) => {
                const cat = report.byCategory[category]
                return (
                  <div
                    key={category}
                    className="rounded-md border border-border bg-background/50 p-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono">{category}</span>
                      <Badge variant="outline">{cat.count}</Badge>
                    </div>
                    <div className="mt-2 space-y-1">
                      {cat.issues.slice(0, 3).map((issue) => (
                        <div key={issue.id} className="flex items-center gap-1.5 text-xs">
                          <SeverityBadge severity={issue.severity} />
                          <span className="truncate">{issue.affectedEntity}</span>
                        </div>
                      ))}
                      {cat.count > 3 && (
                        <div className="text-xs text-muted-foreground">
                          +{cat.count - 3} more...
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function StatItem({
  icon: Icon,
  label,
  value,
  color,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: number
  color?: string
}) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-border/50 bg-background/50 p-2">
      <Icon className={cn('h-4 w-4', color || 'text-muted-foreground')} />
      <div>
        <div className="text-[10px] text-muted-foreground">{label}</div>
        <div className="font-semibold">{value}</div>
      </div>
    </div>
  )
}

function SummaryBadge({
  icon: Icon,
  label,
  count,
  color,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  count: number
  color: string
}) {
  return (
    <div className={cn('flex items-center gap-3 rounded-lg border p-3', color)}>
      <Icon className="h-5 w-5" />
      <div>
        <div className="text-xs opacity-80">{label}</div>
        <div className="text-lg font-bold">{count}</div>
      </div>
    </div>
  )
}
