'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type React from 'react'
import {
  DatabaseZap,
  FileJson,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  WandSparkles,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import type { DatabricksConnectionStatus } from '@/lib/databricks/types'
import { cn } from '@/lib/utils'

const defaultSchema = JSON.stringify({
  contract_name: {
    type: 'string',
    description: 'Nome do contrato ou documento analisado.',
  },
  owner: {
    type: 'string',
    description: 'Responsavel pelo ativo, contrato ou pipeline.',
  },
  critical_tables: {
    type: 'array',
    description: 'Tabelas criticas citadas no documento.',
    items: { type: 'string' },
  },
  risk_level: {
    type: 'enum',
    labels: ['low', 'medium', 'high'],
    description: 'Nivel de risco para engenharia de dados.',
  },
}, null, 2)

export function DatabricksWorkbench() {
  const [status, setStatus] = useState<DatabricksConnectionStatus | null>(null)
  const [sourceType, setSourceType] = useState<'text' | 'table'>('text')
  const [text, setText] = useState('Contrato do pipeline orders_gold. Owner: data-platform. SLA: 2 horas. Tabelas criticas: bronze.orders, silver.orders, gold.orders.')
  const [tableName, setTableName] = useState('main.default.documents')
  const [contentColumn, setContentColumn] = useState('content')
  const [catalog, setCatalog] = useState('')
  const [schema, setSchema] = useState('')
  const [extractionSchema, setExtractionSchema] = useState(defaultSchema)
  const [instructions, setInstructions] = useState('Extraia informacoes relevantes para revisao de engenharia de dados. Marque risco alto quando houver SLA, tabelas criticas ou dependencia downstream.')
  const [enableCitations, setEnableCitations] = useState(true)
  const [enableConfidenceScores, setEnableConfidenceScores] = useState(true)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<Record<string, unknown> | null>(null)

  const configured = Boolean(status?.configured)
  const generatedSql = useMemo(() => {
    const payload = result?.request as { statement?: string } | undefined
    return payload?.statement || String(result?.generatedSql || '')
  }, [result])

  const loadStatus = useCallback(async () => {
    const response = await fetch('/api/databricks/status')
    const data = await response.json()
    setStatus(data)
  }, [])

  useEffect(() => {
    loadStatus()
  }, [loadStatus])

  const runPreview = useCallback(async (confirmed: boolean) => {
    setLoading(true)
    setResult(null)
    try {
      const response = await fetch('/api/databricks/ai-extract/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceType,
          text,
          tableName,
          contentColumn,
          catalog: catalog || undefined,
          schema: schema || undefined,
          extractionSchema,
          instructions,
          enableCitations,
          enableConfidenceScores,
          confirmed,
        }),
      })
      const data = await response.json().catch(() => ({}))
      setResult({
        httpStatus: response.status,
        ...data,
      })
    } catch (error) {
      setResult({
        ok: false,
        source: 'browser',
        error: error instanceof Error ? error.message : 'Falha ao preparar preview Databricks.',
      })
    } finally {
      setLoading(false)
    }
  }, [
    catalog,
    contentColumn,
    enableCitations,
    enableConfidenceScores,
    extractionSchema,
    instructions,
    schema,
    sourceType,
    tableName,
    text,
  ])

  return (
    <div className="mx-auto grid max-w-7xl gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_420px] lg:p-6">
      <section className="space-y-4">
        <div className="rounded-lg border border-border bg-card/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15">
                <DatabaseZap className="h-5 w-5 text-primary" />
              </div>
              <div>
                <h2 className="text-base font-semibold">Databricks Information Extraction</h2>
                <p className="text-sm text-muted-foreground">
                  Gere SQL seguro para `ai_extract` e execute preview via SQL Warehouse quando configurado.
                </p>
              </div>
            </div>
            <Badge variant={configured ? 'secondary' : 'outline'}>
              {configured ? 'conectado' : 'env pendente'}
            </Badge>
          </div>
        </div>

        <Card className="rounded-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <WandSparkles className="h-4 w-4 text-primary" />
              Fonte e esquema de extracao
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setSourceType('text')}
                className={cn(
                  'rounded-md border border-border px-3 py-2 text-left text-sm',
                  sourceType === 'text' && 'border-primary bg-primary/10',
                )}
              >
                Texto direto
              </button>
              <button
                type="button"
                onClick={() => setSourceType('table')}
                className={cn(
                  'rounded-md border border-border px-3 py-2 text-left text-sm',
                  sourceType === 'table' && 'border-primary bg-primary/10',
                )}
              >
                Tabela Unity Catalog
              </button>
            </div>

            {sourceType === 'text' ? (
              <Field label="Texto de entrada">
                <Textarea value={text} onChange={(event) => setText(event.target.value)} className="min-h-32" />
              </Field>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Tabela">
                  <Input value={tableName} onChange={(event) => setTableName(event.target.value)} />
                </Field>
                <Field label="Coluna de texto">
                  <Input value={contentColumn} onChange={(event) => setContentColumn(event.target.value)} />
                </Field>
              </div>
            )}

            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Catalog opcional">
                <Input value={catalog} onChange={(event) => setCatalog(event.target.value)} placeholder="main" />
              </Field>
              <Field label="Schema opcional">
                <Input value={schema} onChange={(event) => setSchema(event.target.value)} placeholder="default" />
              </Field>
            </div>

            <Field label="Schema JSON">
              <Textarea
                value={extractionSchema}
                onChange={(event) => setExtractionSchema(event.target.value)}
                className="min-h-72 font-mono text-xs"
              />
            </Field>

            <Field label="Instrucoes globais">
              <Textarea
                value={instructions}
                onChange={(event) => setInstructions(event.target.value)}
                className="min-h-20"
              />
            </Field>

            <div className="grid gap-2 sm:grid-cols-2">
              <ToggleRow
                label="Citations"
                checked={enableCitations}
                onCheckedChange={setEnableCitations}
              />
              <ToggleRow
                label="Confidence scores"
                checked={enableConfidenceScores}
                onCheckedChange={setEnableConfidenceScores}
              />
            </div>
          </CardContent>
        </Card>
      </section>

      <aside className="space-y-4">
        <Card className="rounded-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Conexao segura
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="rounded-md border border-border bg-background/50 p-3">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Workspace</span>
                <span className="font-medium">{status?.host || 'nao configurado'}</span>
              </div>
              <Separator className="my-3" />
              <div className="grid gap-2 text-xs text-muted-foreground">
                <span>{status?.config.hostEnvVar || 'DATABRICKS_HOST'}</span>
                <span>{status?.config.tokenEnvVar || 'DATABRICKS_TOKEN'}</span>
                <span>{status?.config.warehouseIdEnvVar || 'DATABRICKS_SQL_WAREHOUSE_ID'}</span>
              </div>
            </div>
            {status?.missingEnvVars?.length ? (
              <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                Pendentes: {status.missingEnvVars.join(', ')}
              </div>
            ) : null}
            <Button variant="outline" size="sm" onClick={loadStatus}>
              <RefreshCw className="h-4 w-4" />
              Atualizar
            </Button>
          </CardContent>
        </Card>

        <Card className="rounded-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileJson className="h-4 w-4 text-primary" />
              Preview
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => runPreview(false)} disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <WandSparkles className="h-4 w-4" />}
                Gerar SQL
              </Button>
              <Button onClick={() => runPreview(true)} disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                Executar
              </Button>
            </div>

            {generatedSql && (
              <pre className="max-h-72 overflow-auto rounded-md border border-border bg-[#0a0a0a] p-3 text-xs text-muted-foreground">
                {generatedSql}
              </pre>
            )}

            {result && (
              <pre className="max-h-96 overflow-auto rounded-md border border-border bg-background/70 p-3 text-xs text-muted-foreground">
                {JSON.stringify(result, null, 2)}
              </pre>
            )}
          </CardContent>
        </Card>
      </aside>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  )
}

function ToggleRow({
  label,
  checked,
  onCheckedChange,
}: {
  label: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between rounded-md border border-border px-3 py-2">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  )
}
