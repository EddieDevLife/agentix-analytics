'use client'

import { useCallback, useMemo, useState } from 'react'
import type React from 'react'
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@/components/ui/resizable'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { SQLEditor } from '@/components/editor/sql-editor'
import { ExamplesDropdown } from '@/components/editor/examples-dropdown'
import { LineageGraph } from '@/components/lineage/lineage-graph'
import { DetailsPanel } from '@/components/details/details-panel'
import type { Lineage, Table, AnalysisState } from '@/lib/lineage/types'
import type { SQLExample } from '@/lib/lineage/examples'
import { LineageSchema } from '@/lib/lineage/types'
import {
  AlertCircle,
  BarChart3,
  GitCompare,
  History,
  Cpu,
  DatabaseZap,
  FileSearch,
  Loader2,
  ShieldAlert,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react'

const defaultSQL = `-- Cole sua query SQL aqui ou selecione um exemplo
-- Use Ctrl+Enter para analisar

SELECT
    c.customer_id,
    c.customer_name,
    SUM(o.total_amount) AS total_spent
FROM customers c
INNER JOIN orders o ON c.customer_id = o.customer_id
WHERE o.order_date >= '2024-01-01'
GROUP BY c.customer_id, c.customer_name
ORDER BY total_spent DESC`

type EngineeringInsight = {
  severity: 'low' | 'medium' | 'high' | 'critical'
  breakRisk: number
  criticalTables: string[]
  recommendations: string[]
}

type LineageComparison = {
  hasBaseline: boolean
  status: 'no_baseline' | 'unchanged' | 'changed'
  riskLevel: 'low' | 'medium' | 'high'
  summary: string
  addedTables: string[]
  removedTables: string[]
  addedRelationships: string[]
  removedRelationships: string[]
  changedColumns: Array<{
    table: string
    added: string[]
    removed: string[]
  }>
}

export function LineageWorkbench() {
  const [sql, setSql] = useState(defaultSQL)
  const [useLocalParser, setUseLocalParser] = useState(false)
  const [productSlug, setProductSlug] = useState('default-data-product')
  const [runId, setRunId] = useState(`local-${new Date().toISOString().slice(0, 10)}`)
  const [historyCount, setHistoryCount] = useState(0)
  const [comparison, setComparison] = useState<LineageComparison | null>(null)
  const [studioMessage, setStudioMessage] = useState<string | null>(null)
  const [analysisState, setAnalysisState] = useState<AnalysisState>({
    status: 'idle',
    lineage: null,
    error: null,
  })
  const [selectedTable, setSelectedTable] = useState<Table | null>(null)

  const handleAnalyze = useCallback(async () => {
    if (!sql.trim()) return

    setAnalysisState({ status: 'analyzing', lineage: null, error: null })
    setSelectedTable(null)

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sql, useLocalParser }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Falha ao analisar SQL')
      }

      const contentType = response.headers.get('content-type') || ''
      let payload: unknown

      if (contentType.includes('application/json')) {
        payload = await response.json()
      } else {
        const reader = response.body?.getReader()
        if (!reader) throw new Error('No response body')

        const decoder = new TextDecoder()
        let fullText = ''

        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          fullText += decoder.decode(value, { stream: true })
        }
        payload = JSON.parse(fullText)
      }

      const parsed = LineageSchema.safeParse(payload)
      if (!parsed.success) throw new Error('Resposta de linhagem invalida')

      setAnalysisState({
        status: 'success',
        lineage: parsed.data,
        error: null,
      })
      setStudioMessage(null)

      const [historyResponse, compareResponse] = await Promise.all([
        fetch('/api/studio/history', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            productSlug,
            runId,
            parserUsed: useLocalParser ? 'local' : 'ai',
            sql,
            lineage: parsed.data,
          }),
        }),
        fetch('/api/studio/compare', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productSlug, lineage: parsed.data }),
        }),
      ])

      if (historyResponse.ok) {
        const history = await fetch(`/api/studio/history?productSlug=${encodeURIComponent(productSlug)}&limit=20`)
          .then((res) => res.json())
          .catch(() => ({ records: [] }))
        setHistoryCount(Array.isArray(history.records) ? history.records.length : 0)
      }

      if (compareResponse.ok) {
        const data = await compareResponse.json()
        setComparison(data.comparison || null)
      }
    } catch (error) {
      setAnalysisState({
        status: 'error',
        lineage: null,
        error: error instanceof Error ? error.message : 'Erro desconhecido',
      })
    }
  }, [productSlug, runId, sql, useLocalParser])

  const handleExampleSelect = useCallback((example: SQLExample) => {
    setSql(example.sql)
    setAnalysisState({ status: 'idle', lineage: null, error: null })
    setComparison(null)
    setStudioMessage(null)
    setSelectedTable(null)
  }, [])

  const saveCurrentBaseline = useCallback(async () => {
    if (!analysisState.lineage) return

    const response = await fetch('/api/studio/baseline', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productSlug,
        sql,
        lineage: analysisState.lineage,
      }),
    })

    if (response.ok) {
      setStudioMessage('Baseline salvo para este produto.')
      const data = await fetch('/api/studio/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productSlug, lineage: analysisState.lineage }),
      }).then((res) => res.json()).catch(() => null)
      setComparison(data?.comparison || null)
    } else {
      setStudioMessage('Nao foi possivel salvar o baseline.')
    }
  }, [analysisState.lineage, productSlug, sql])

  const insight = useMemo(
    () => deriveEngineeringInsight(analysisState.lineage),
    [analysisState.lineage],
  )
  const isAnalyzing = analysisState.status === 'analyzing'

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card/30 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/15">
            <DatabaseZap className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">Data Engineering Studio</h2>
            <p className="text-xs text-muted-foreground">Lineage, contract health, impact and review in one workbench.</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-2 lg:flex">
            <Input
              value={productSlug}
              onChange={(event) => setProductSlug(event.target.value)}
              className="h-9 w-48 text-xs"
              aria-label="Produto de dados"
            />
            <Input
              value={runId}
              onChange={(event) => setRunId(event.target.value)}
              className="h-9 w-44 text-xs"
              aria-label="Run"
            />
          </div>
          <div className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5">
            <Switch
              id="parser-mode"
              checked={useLocalParser}
              onCheckedChange={setUseLocalParser}
            />
            <Label htmlFor="parser-mode" className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
              {useLocalParser ? <Cpu className="h-3.5 w-3.5" /> : <Zap className="h-3.5 w-3.5" />}
              {useLocalParser ? 'Parser Local' : 'IA'}
            </Label>
          </div>
          <Badge variant={insight.severity === 'critical' || insight.severity === 'high' ? 'destructive' : 'secondary'}>
            Risco {insight.breakRisk}%
          </Badge>
        </div>
      </div>

      <div className="grid border-b border-border bg-background/60 px-4 py-3 lg:grid-cols-4">
        <StudioModule icon={FileSearch} label="Lineage Analyzer" value={`${analysisState.lineage?.tables.length || 0} tabelas`} />
        <StudioModule icon={ShieldAlert} label="SQL Contract Health" value={insight.severity.toUpperCase()} />
        <StudioModule icon={BarChart3} label="Impact Analysis" value={`${insight.criticalTables.length} criticas`} />
        <StudioModule icon={History} label="Historico do Produto" value={`${historyCount} runs`} />
      </div>

      <div className="min-h-0 flex-1">
        <ResizablePanelGroup direction="horizontal">
          <ResizablePanel defaultSize={30} minSize={20} maxSize={48}>
            <div className="flex h-full flex-col bg-card/20">
              <div className="flex items-center justify-between border-b border-border bg-card/40 px-3 py-2">
                <div className="flex items-center gap-2">
                  <Terminal className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-medium">SQL Editor</span>
                </div>
                <div className="flex items-center gap-2">
                  <ExamplesDropdown onSelect={handleExampleSelect} disabled={isAnalyzing} />
                  <Button onClick={handleAnalyze} disabled={isAnalyzing || !sql.trim()} size="sm" className="gap-2">
                    {isAnalyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                    {isAnalyzing ? 'Analisando...' : 'Analisar'}
                  </Button>
                </div>
              </div>

              <div className="min-h-0 flex-1 p-2">
                <SQLEditor
                  value={sql}
                  onChange={setSql}
                  onAnalyze={handleAnalyze}
                  disabled={isAnalyzing}
                />
              </div>

              {analysisState.status === 'error' && (
                <div className="mx-2 mb-2 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                  <div>
                    <p className="text-sm font-medium text-destructive">Erro na analise</p>
                    <p className="mt-0.5 text-xs text-destructive/80">{analysisState.error}</p>
                  </div>
                </div>
              )}
            </div>
          </ResizablePanel>

          <ResizableHandle withHandle />

          <ResizablePanel defaultSize={50} minSize={30}>
            <div className="h-full p-2">
              {isAnalyzing ? (
                <div className="flex h-full flex-col items-center justify-center rounded-lg border border-border bg-card">
                  <Loader2 className="mb-4 h-8 w-8 animate-spin text-primary" />
                  <p className="font-medium text-foreground">Analisando SQL</p>
                  <p className="mt-1 text-sm text-muted-foreground">Extraindo linhagem, risco e impacto</p>
                </div>
              ) : (
                <LineageGraph
                  lineage={analysisState.lineage}
                  onTableSelect={setSelectedTable}
                  className="rounded-lg border border-border"
                />
              )}
            </div>
          </ResizablePanel>

          <ResizableHandle withHandle />

          <ResizablePanel defaultSize={20} minSize={16} maxSize={35}>
            <div className="flex h-full flex-col border-l border-border bg-card/20">
              <div className="border-b border-border bg-card/40 px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">Detalhes</span>
                  {selectedTable && <Badge variant="outline">{selectedTable.name}</Badge>}
                </div>
              </div>
              <div className="min-h-0 flex-1">
                <DetailsPanel
                  selectedTable={selectedTable}
                  lineage={analysisState.lineage}
                  onClose={() => setSelectedTable(null)}
                />
              </div>
              {analysisState.lineage && (
                <div className="border-t border-border p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-muted-foreground">Baseline e drift</p>
                    <Button size="sm" variant="outline" onClick={saveCurrentBaseline}>
                      <GitCompare className="h-3.5 w-3.5" />
                      Baseline
                    </Button>
                  </div>
                  {studioMessage && (
                    <div className="mb-2 rounded-md border border-border bg-background/60 p-2 text-xs text-muted-foreground">
                      {studioMessage}
                    </div>
                  )}
                  {comparison && (
                    <div className="mb-3 rounded-md border border-border bg-background/60 p-2 text-xs text-muted-foreground">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span>{comparison.summary}</span>
                        <Badge variant={comparison.riskLevel === 'high' ? 'destructive' : 'secondary'}>
                          {comparison.riskLevel}
                        </Badge>
                      </div>
                      {comparison.status === 'changed' && (
                        <p>
                          +{comparison.addedTables.length} tabelas, -{comparison.removedTables.length} tabelas,
                          {' '}{comparison.changedColumns.length} tabela(s) com colunas alteradas.
                        </p>
                      )}
                    </div>
                  )}
                  <p className="mb-2 text-xs font-medium text-muted-foreground">Acoes recomendadas</p>
                  <div className="space-y-2">
                    {insight.recommendations.map((item) => (
                      <div key={item} className="rounded-md border border-border bg-background/60 p-2 text-xs text-muted-foreground">
                        {item}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>
    </div>
  )
}

function StudioModule({ icon: Icon, label, value }: {
  icon: React.ElementType
  label: string
  value: string
}) {
  return (
    <div className="flex items-center gap-3 border-border py-2 lg:border-r lg:px-4 last:lg:border-r-0">
      <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted">
        <Icon className="h-4 w-4 text-primary" />
      </div>
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm font-medium">{value}</p>
      </div>
    </div>
  )
}

function deriveEngineeringInsight(lineage: Lineage | null): EngineeringInsight {
  if (!lineage) {
    return {
      severity: 'low',
      breakRisk: 0,
      criticalTables: [],
      recommendations: ['Execute uma analise para gerar recomendacoes de engenharia.'],
    }
  }

  if (lineage.engineeringInsights) return lineage.engineeringInsights

  const criticalTables = lineage.tables
    .filter((table) => table.type === 'target' || table.columns.length >= 6)
    .map((table) => table.name)
  const transformCount = lineage.relationships.filter((rel) => rel.type !== 'direct').length
  const breakRisk = Math.min(95, lineage.tables.length * 8 + transformCount * 6)
  const severity: EngineeringInsight['severity'] =
    breakRisk >= 75 ? 'critical' : breakRisk >= 50 ? 'high' : breakRisk >= 25 ? 'medium' : 'low'

  return {
    severity,
    breakRisk,
    criticalTables,
    recommendations: [
      'Validar owners e contratos das tabelas destino antes do deploy.',
      'Revisar transformacoes agregadas e filtros com impacto em metricas.',
      'Publicar o resultado no historico do Hive para comparacao futura.',
    ],
  }
}
