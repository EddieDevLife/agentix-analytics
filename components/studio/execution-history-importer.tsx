'use client'

import { useCallback, useState } from 'react'
import {
  Loader2,
  Download,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Activity,
  Shield,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

type ImportResult = {
  totalJobsScanned: number
  totalRunsImported: number
  totalPipelinesScanned: number
  totalPipelineEventsImported: number
  errors: string[]
  importedAt: string
}

export function ExecutionHistoryImporter() {
  const [importing, setImporting] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)

  const triggerImport = useCallback(async () => {
    setImporting(true)
    setResult(null)
    try {
      const response = await fetch('/api/studio/import-history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ limitPerJob: 25 }),
      })
      const data = await response.json()
      if (data.ok) setResult(data.result)
    } catch {
      // Silently fail
    } finally {
      setImporting(false)
    }
  }, [])

  return (
    <Card className="rounded-lg">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base">
          <div className="flex items-center gap-2">
            <Download className="h-4 w-4 text-primary" />
            Execution History Importer
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={triggerImport}
            disabled={importing}
          >
            {importing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Importar Historico
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="mb-4 text-sm text-muted-foreground">
          Importa execucoes recentes de Jobs e Pipelines do Databricks para o Pulse Events.
          Isso alimenta o dashboard de eventos com dados reais de producao.
        </p>

        {result && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <StatItem
                icon={Activity}
                label="Jobs Scanned"
                value={result.totalJobsScanned}
              />
              <StatItem
                icon={Clock}
                label="Runs Imported"
                value={result.totalRunsImported}
                color="text-green-400"
              />
              <StatItem
                icon={Shield}
                label="Pipelines Scanned"
                value={result.totalPipelinesScanned}
              />
              <StatItem
                icon={Activity}
                label="Pipeline Events"
                value={result.totalPipelineEventsImported}
                color="text-green-400"
              />
            </div>

            {result.errors.length > 0 && (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3">
                <div className="flex items-center gap-2 text-sm text-destructive">
                  <AlertTriangle className="h-4 w-4" />
                  {result.errors.length} erro(s) durante a importacao
                </div>
                <ul className="mt-2 space-y-1 text-xs text-destructive/80">
                  {result.errors.slice(0, 5).map((error, i) => (
                    <li key={i} className="truncate">{error}</li>
                  ))}
                  {result.errors.length > 5 && (
                    <li>+{result.errors.length - 5} more...</li>
                  )}
                </ul>
              </div>
            )}

            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <CheckCircle2 className="h-3.5 w-3.5 text-green-400" />
              Importado em {new Date(result.importedAt).toLocaleString()}
            </div>
          </div>
        )}

        {!result && !importing && (
          <div className="p-6 text-center text-sm text-muted-foreground">
            Click "Importar Historico" to import recent job runs and pipeline states into Pulse.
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
      <Icon className={color || 'h-4 w-4 text-muted-foreground'} />
      <div>
        <div className="text-[10px] text-muted-foreground">{label}</div>
        <div className="font-semibold">{value}</div>
      </div>
    </div>
  )
}
