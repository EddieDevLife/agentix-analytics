'use client'

import { useCallback, useState } from 'react'
import {
  Loader2,
  Search,
  AlertTriangle,
  AlertCircle,
  Info,
  Shield,
  CheckCircle2,
  Database,
  FileText,
  Activity,
  ArrowRight,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

type CrawlerFindingSeverity = 'info' | 'warning' | 'critical'

type CrawlerFinding = {
  id: string
  type: string
  severity: CrawlerFindingSeverity
  title: string
  description: string
  entity: string
  entityType: string
  evidence: Record<string, unknown>
  recommendation: string
}

type CrawlerReport = {
  crawledAt: string
  durationMs: number
  scope: {
    catalogs: number
    schemas: number
    tables: number
    volumes: number
    jobs: number
    pipelines: number
  }
  summary: {
    totalFindings: number
    critical: number
    warnings: number
    info: number
    healthScore: number
  }
  findings: CrawlerFinding[]
}

export function DataCrawlerView() {
  const [crawling, setCrawling] = useState(false)
  const [report, setReport] = useState<CrawlerReport | null>(null)

  const triggerCrawl = useCallback(async () => {
    setCrawling(true)
    setReport(null)
    try {
      const response = await fetch('/api/studio/crawler', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })
      const data = await response.json()
      if (data.ok) setReport(data.report)
    } catch {
      // Silently fail
    } finally {
      setCrawling(false)
    }
  }, [])

  return (
    <Card className="rounded-lg">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-primary" />
            Data Crawler Agent
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={triggerCrawl}
            disabled={crawling}
          >
            {crawling ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            Executar Scan
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="mb-4 text-sm text-muted-foreground">
          Scanner read-only que mapeia todo o ecossistema Databricks (Unity Catalog, Jobs, Pipelines)
          e identifica problemas como PII exposto, tabelas sem owner, e gargalos.
        </p>

        {report && (
          <div className="space-y-4">
            {/* Health Score */}
            <div className="flex items-center gap-4 rounded-md border border-border/50 bg-background/50 p-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-full border-4"
                style={{
                  borderColor: report.summary.healthScore >= 80 ? '#22c55e' : report.summary.healthScore >= 50 ? '#eab308' : '#ef4444',
                }}
              >
                <span className="text-2xl font-bold">{report.summary.healthScore}</span>
              </div>
              <div>
                <div className="text-sm font-medium">Health Score</div>
                <div className="text-xs text-muted-foreground">
                  {report.summary.healthScore >= 80
                    ? 'Saude boa - poucos problemas criticos'
                    : report.summary.healthScore >= 50
                      ? 'Atencao necessaria - problemas moderados'
                      : 'Critico - acao imediata necessaria'}
                </div>
              </div>
            </div>

            {/* Scope Stats */}
            <div className="grid gap-2 sm:grid-cols-3">
              <ScopeStat icon={Database} label="Catalogs" value={report.scope.catalogs} />
              <ScopeStat icon={Database} label="Schemas" value={report.scope.schemas} />
              <ScopeStat icon={FileText} label="Tables" value={report.scope.tables} />
              <ScopeStat icon={FileText} label="Volumes" value={report.scope.volumes} />
              <ScopeStat icon={Activity} label="Jobs" value={report.scope.jobs} />
              <ScopeStat icon={Activity} label="Pipelines" value={report.scope.pipelines} />
            </div>

            {/* Summary */}
            <div className="grid gap-2 sm:grid-cols-4">
              <SummaryStat
                icon={AlertCircle}
                label="Critical"
                value={report.summary.critical}
                color="text-destructive"
              />
              <SummaryStat
                icon={AlertTriangle}
                label="Warnings"
                value={report.summary.warnings}
                color="text-yellow-400"
              />
              <SummaryStat
                icon={Info}
                label="Info"
                value={report.summary.info}
                color="text-blue-400"
              />
              <SummaryStat
                icon={Search}
                label="Total"
                value={report.summary.totalFindings}
                color="text-muted-foreground"
              />
            </div>

            {/* Findings */}
            {report.findings.length > 0 && (
              <div className="space-y-2">
                <div className="text-sm font-medium">Findings</div>
                <div className="max-h-96 space-y-2 overflow-y-auto">
                  {report.findings.slice(0, 20).map((finding) => (
                    <div
                      key={finding.id}
                      className="rounded-md border border-border/50 bg-background/50 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2">
                          {finding.severity === 'critical' && (
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                          )}
                          {finding.severity === 'warning' && (
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-yellow-400" />
                          )}
                          {finding.severity === 'info' && (
                            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
                          )}
                          <div>
                            <div className="text-sm font-medium">{finding.title}</div>
                            <div className="text-xs text-muted-foreground">{finding.description}</div>
                          </div>
                        </div>
                      </div>
                      <div className="mt-2 flex items-center gap-2 text-xs">
                        <Badge type={finding.entityType} />
                        <ArrowRight className="h-3 w-3 text-muted-foreground" />
                        <span className="text-muted-foreground">{finding.entity}</span>
                      </div>
                      <div className="mt-2 text-xs text-muted-foreground">
                        <Shield className="mr-1 inline h-3 w-3" />
                        {finding.recommendation}
                      </div>
                    </div>
                  ))}
                  {report.findings.length > 20 && (
                    <div className="text-center text-xs text-muted-foreground">
                      +{report.findings.length - 20} mais findings (exibindo primeiros 20)
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <CheckCircle2 className="h-3.5 w-3.5 text-green-400" />
              Scan concluido em {(report.durationMs / 1000).toFixed(1)}s - {new Date(report.crawledAt).toLocaleString()}
            </div>
          </div>
        )}

        {!report && !crawling && (
          <div className="p-6 text-center text-sm text-muted-foreground">
            Click "Executar Scan" para mapear o ecossistema Databricks e identificar problemas.
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function ScopeStat({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: number
}) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-border/50 bg-background/50 p-2">
      <Icon className="h-4 w-4 text-muted-foreground" />
      <div>
        <div className="text-[10px] text-muted-foreground">{label}</div>
        <div className="font-semibold">{value}</div>
      </div>
    </div>
  )
}

function SummaryStat({
  icon: Icon,
  label,
  value,
  color,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: number
  color: string
}) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-border/50 bg-background/50 p-2">
      <Icon className={`h-4 w-4 ${color}`} />
      <div>
        <div className="text-[10px] text-muted-foreground">{label}</div>
        <div className="font-semibold">{value}</div>
      </div>
    </div>
  )
}

function Badge({ type }: { type: string }) {
  const colors: Record<string, string> = {
    table: 'bg-purple-500/20 text-purple-300',
    schema: 'bg-blue-500/20 text-blue-300',
    job: 'bg-orange-500/20 text-orange-300',
    pipeline: 'bg-green-500/20 text-green-300',
    volume: 'bg-yellow-500/20 text-yellow-300',
    catalog: 'bg-indigo-500/20 text-indigo-300',
  }

  return (
    <span className={`rounded px-1.5 py-0.5 text-[10px] uppercase ${colors[type] || 'bg-muted-foreground/20 text-muted-foreground'}`}>
      {type}
    </span>
  )
}
