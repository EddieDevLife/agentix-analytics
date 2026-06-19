import Link from 'next/link'
import { AppShell } from '@/components/layout/app-shell'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  ArrowRight,
  Bot,
  Braces,
  DatabaseZap,
  GitBranch,
  PlugZap,
  Workflow,
} from 'lucide-react'

const workAreas = [
  {
    href: '/studio',
    title: 'Data Engineering Studio',
    description: 'Bancada principal para lineage, contract health, impact analysis e pipeline review.',
    icon: DatabaseZap,
    badge: 'Produto principal',
  },
  {
    href: '/playground',
    title: 'Agent Playground',
    description: 'Monte squads de agentes, prompts, dependencias e tools MCP em modo preview.',
    icon: Bot,
    badge: 'Customizavel',
  },
  {
    href: '/studio/lineage',
    title: 'Lineage Analyzer',
    description: 'Experiencia atual de analise SQL preservada e reposicionada dentro do Studio.',
    icon: GitBranch,
    badge: 'Compatível',
  },
  {
    href: '/studio/databricks',
    title: 'Databricks Studio',
    description: 'Preview de ai_extract e SQL Warehouse com credenciais por env vars.',
    icon: Braces,
    badge: 'Preview',
  },
]

export default function HomePage() {
  return (
    <AppShell
      title="Mission Control"
      description="Entrada operacional do Agentix Analytics"
    >
      <div className="mx-auto max-w-7xl space-y-6 p-4 lg:p-6">
        <section className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-lg border border-border bg-card/50 p-5">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15">
                <Workflow className="h-5 w-5 text-primary" />
              </div>
              <div>
                <h2 className="text-lg font-semibold">Agentix Analytics Workspace</h2>
                <p className="text-sm text-muted-foreground">
                  Controle a fabrica generica no Playground e concentre o produto de engenharia de dados no Studio.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/studio">
                  Abrir Studio
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/playground">
                  Abrir Playground
                  <Bot className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>

          <div className="grid gap-3 rounded-lg border border-border bg-card/30 p-4">
            <StatusRow label="Analytics shell" value="modular" />
            <StatusRow label="Data Lineage API" value="/api/analyze" />
            <StatusRow label="MCP registry" value="mock/http ready" />
            <StatusRow label="Hive bridge" value="preview contract" />
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {workAreas.map((area) => {
            const Icon = area.icon
            return (
              <Card key={area.href} className="rounded-lg">
                <CardHeader className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-md bg-muted">
                      <Icon className="h-4 w-4 text-primary" />
                    </div>
                    <Badge variant="secondary">{area.badge}</Badge>
                  </div>
                  <CardTitle className="text-base">{area.title}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="min-h-12 text-sm text-muted-foreground">{area.description}</p>
                  <Button variant="outline" className="w-full justify-between" asChild>
                    <Link href={area.href}>
                      Entrar
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            )
          })}
        </section>

        <section className="rounded-lg border border-border bg-card/30 p-4">
          <div className="mb-3 flex items-center gap-2">
            <PlugZap className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-medium">MCP v1</h3>
          </div>
          <p className="text-sm text-muted-foreground">
            O primeiro ciclo registra servidores, lista tools mockadas ou HTTP e bloqueia invocacoes sensiveis por padrao.
            O Playground ja referencia essas tools no payload que sera enviado ao Hive.
          </p>
        </section>
      </div>
    </AppShell>
  )
}

function StatusRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-background/50 px-3 py-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <Badge variant="outline">{value}</Badge>
    </div>
  )
}
