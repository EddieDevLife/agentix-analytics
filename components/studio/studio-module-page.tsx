import Link from 'next/link'
import { AppShell } from '@/components/layout/app-shell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  FileSearch,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react'

type ModulePageProps = {
  title: string
  description: string
  status: string
  icon: LucideIcon
  metrics: Array<{ label: string; value: string }>
  workflow: string[]
  checks: string[]
  primaryAction?: {
    label: string
    href: string
  }
}

export function StudioModulePage({
  title,
  description,
  status,
  icon: Icon,
  metrics,
  workflow,
  checks,
  primaryAction = { label: 'Abrir Lineage Analyzer', href: '/studio/lineage' },
}: ModulePageProps) {
  return (
    <AppShell
      title={title}
      description={description}
      actions={
        <Button asChild size="sm">
          <Link href={primaryAction.href}>
            {primaryAction.label}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      }
    >
      <div className="mx-auto max-w-7xl space-y-6 p-4 lg:p-6">
        <section className="rounded-lg border border-border bg-card/50 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex max-w-3xl items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15">
                <Icon className="h-5 w-5 text-primary" />
              </div>
              <div>
                <h2 className="text-lg font-semibold">{title}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{description}</p>
              </div>
            </div>
            <Badge variant="secondary">{status}</Badge>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {metrics.map((metric) => (
            <Card key={metric.label} className="rounded-lg">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  {metric.label}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold">{metric.value}</p>
              </CardContent>
            </Card>
          ))}
        </section>

        <section className="grid gap-4 lg:grid-cols-[0.95fr_1.05fr]">
          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ClipboardCheck className="h-4 w-4 text-primary" />
                Fluxo operacional
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {workflow.map((item, index) => (
                <div key={item} className="flex gap-3 rounded-md border border-border bg-background/50 p-3">
                  <Badge variant="outline">{index + 1}</Badge>
                  <p className="text-sm text-muted-foreground">{item}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="rounded-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                Criterios de aceite
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {checks.map((item) => (
                <div key={item} className="rounded-md border border-border bg-background/50 p-3 text-sm text-muted-foreground">
                  {item}
                </div>
              ))}
            </CardContent>
          </Card>
        </section>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href="/studio">
              <ArrowLeft className="h-4 w-4" />
              Voltar ao Studio
            </Link>
          </Button>
          <Button asChild>
            <Link href="/studio/lineage">
              Abrir bancada SQL
              <FileSearch className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>
    </AppShell>
  )
}

export const moduleIcons = {
  contract: ShieldAlert,
  impact: BarChart3,
  quality: CheckCircle2,
  pipeline: FileSearch,
}
