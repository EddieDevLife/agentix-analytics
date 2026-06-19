import Link from 'next/link'
import { AppShell } from '@/components/layout/app-shell'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { PulseEventsDashboard } from '@/components/studio/pulse-events-dashboard'
import { DataHealthReportView } from '@/components/studio/data-health-report'
import { ArchitectureMapGraph } from '@/components/studio/architecture-map-graph'
import { ExecutionHistoryImporter } from '@/components/studio/execution-history-importer'
import { DataCrawlerView } from '@/components/studio/data-crawler'
import { CronSchedulerView } from '@/components/studio/cron-scheduler'
import { AlertsView } from '@/components/studio/alerts-view'
import { ExportReportsView } from '@/components/studio/export-reports'
import {
  ArrowRight,
  BarChart3,
  Braces,
  CheckCircle2,
  DatabaseZap,
  FileSearch,
  GitBranch,
  ShieldAlert,
} from 'lucide-react'

const modules = [
  {
    title: 'Lineage Analyzer',
    description: 'Analise SQL, grafo interativo e fluxo coluna a coluna.',
    icon: GitBranch,
    href: '/studio/lineage',
    status: 'online',
  },
  {
    title: 'SQL Contract Health',
    description: 'Risco, severidade e checks de quebra de contrato.',
    icon: ShieldAlert,
    href: '/studio/contract-health',
    status: 'integrado',
  },
  {
    title: 'Impact Analysis',
    description: 'Tabelas criticas, transformacoes e blast radius.',
    icon: BarChart3,
    href: '/studio/impact',
    status: 'integrado',
  },
  {
    title: 'Data Quality Checklist',
    description: 'Checklist operacional antes de promover pipelines.',
    icon: CheckCircle2,
    href: '/studio/data-quality',
    status: 'v1',
  },
  {
    title: 'Pipeline Review',
    description: 'Resumo executivo para handoff com Hive e Pulse.',
    icon: FileSearch,
    href: '/studio/pipeline-review',
    status: 'v1',
  },
  {
    title: 'Databricks Studio',
    description: 'ai_extract, SQL Warehouse e Unity Catalog como tools do Studio.',
    icon: Braces,
    href: '/studio/databricks',
    status: 'preview',
  },
]

export default function StudioPage() {
  return (
    <AppShell
      title="Data Engineering Studio"
      description="Produto principal para revisao de engenharia de dados"
      actions={
        <Button asChild size="sm">
          <Link href="/studio/lineage">
            Abrir Lineage
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      }
    >
      <div className="mx-auto max-w-7xl space-y-6 p-4 lg:p-6">
        <section className="rounded-lg border border-border bg-card/50 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <div className="mb-3 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15">
                  <DatabaseZap className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold">Bancada de engenharia de dados</h2>
                  <p className="text-sm text-muted-foreground">
                    Linhagem, contratos, impacto e review de pipeline com a experiencia SQL atual como centro visual.
                  </p>
                </div>
              </div>
            </div>
            <Badge variant="secondary">Studio v1</Badge>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {modules.map((module) => {
            const Icon = module.icon
            return (
              <Card key={module.title} className="rounded-lg">
                <CardHeader className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-md bg-muted">
                      <Icon className="h-4 w-4 text-primary" />
                    </div>
                    <Badge variant="outline">{module.status}</Badge>
                  </div>
                  <CardTitle className="text-base">{module.title}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm text-muted-foreground">{module.description}</p>
                  <Button variant="outline" className="w-full justify-between" asChild>
                    <Link href={module.href}>
                      Abrir modulo
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            )
          })}
        </section>

        <DataHealthReportView />

        <ExecutionHistoryImporter />

        <CronSchedulerView />

        <AlertsView />

        <DataCrawlerView />

        <ArchitectureMapGraph />

        <PulseEventsDashboard />

        <ExportReportsView />
      </div>
    </AppShell>
  )
}
