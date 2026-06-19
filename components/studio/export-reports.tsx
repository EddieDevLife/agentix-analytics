'use client'

import { useState } from 'react'
import {
  Loader2,
  FileJson,
  FileSpreadsheet,
  FileText,
  FileOutput,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

type ExportFormat = 'json' | 'csv' | 'md'

async function generateAndExportReport(
  type: 'crawler' | 'health' | 'alerts' | 'combined',
  format: ExportFormat,
): Promise<void> {
  const response = await fetch('/api/studio/export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, format }),
  })

  if (!response.ok) throw new Error('Failed to generate report')

  const blob = await response.blob()
  const contentDisposition = response.headers.get('content-disposition')
  const filename = contentDisposition
    ? contentDisposition.split('filename=')[1]?.replace(/"/g, '')
    : `agentix-${type}-report.${format === 'json' ? 'json' : format === 'csv' ? 'csv' : 'md'}`

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename || `agentix-${type}-report.${format === 'json' ? 'json' : format === 'csv' ? 'csv' : 'md'}`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function ExportReportsView() {
  const [exporting, setExporting] = useState<string | null>(null)

  const handleExport = async (type: 'crawler' | 'health' | 'alerts' | 'combined', format: ExportFormat) => {
    const key = `${type}-${format}`
    setExporting(key)
    try {
      await generateAndExportReport(type, format)
    } catch {
      // Silently fail
    } finally {
      setExporting(null)
    }
  }

  const formatButtons: { format: ExportFormat; icon: typeof FileJson; label: string }[] = [
    { format: 'json', icon: FileJson, label: 'JSON' },
    { format: 'csv', icon: FileSpreadsheet, label: 'CSV' },
    { format: 'md', icon: FileText, label: 'Markdown' },
  ]

  const reportTypes: { type: 'crawler' | 'health' | 'alerts' | 'combined'; label: string; description: string }[] = [
    { type: 'crawler', label: 'Data Crawler', description: 'Scan completo do ecossistema com findings e health score' },
    { type: 'health', label: 'Data Health', description: 'Relatorio de saude com issues e recomendacoes' },
    { type: 'alerts', label: 'Alertas', description: 'Regras ativas e alertas disparados' },
    { type: 'combined', label: 'Combinado', description: 'Crawler + Health + Alertas em um unico relatorio' },
  ]

  return (
    <Card className="rounded-lg">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <FileOutput className="h-4 w-4 text-primary" />
          Export de Relatorios
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="mb-4 text-sm text-muted-foreground">
          Exporte relatorios do ecossistema Databricks em JSON, CSV ou Markdown para compartilhamento e auditoria.
        </p>

        <div className="space-y-3">
          {reportTypes.map(({ type, label, description }) => (
            <div
              key={type}
              className="flex flex-col gap-2 rounded-md border border-border/50 bg-background/50 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex-1">
                <div className="text-sm font-medium">{label}</div>
                <div className="text-xs text-muted-foreground">{description}</div>
              </div>
              <div className="flex gap-2">
                {formatButtons.map(({ format, icon: Icon, label: formatLabel }) => {
                  const isExporting = exporting === `${type}-${format}`
                  return (
                    <Button
                      key={`${type}-${format}`}
                      variant="outline"
                      size="sm"
                      disabled={isExporting}
                      onClick={() => handleExport(type, format)}
                      className="gap-1.5"
                    >
                      {isExporting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Icon className="h-3.5 w-3.5" />
                      )}
                      {formatLabel}
                    </Button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
