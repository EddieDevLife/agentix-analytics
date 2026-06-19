import { runCrawlerScan, type CrawlerReport, type CrawlerFinding } from '@/lib/studio/data-crawler'
import { recordPulseEvent } from '@/lib/pulse/events'

export type McpCrawlerToolDefinition = {
  name: string
  description: string
  inputSchema: {
    type: 'object'
    properties: Record<string, { type: string; description: string; enum?: string[] }>
    required: string[]
  }
}

export const crawlerMcpTools: McpCrawlerToolDefinition[] = [
  {
    name: 'data_crawler_scan',
    description: 'Executa um scan read-only no ecossistema Databricks (Unity Catalog, Jobs, Pipelines) e gera um relatorio de saude com findings de PII, tabelas sem owner, jobs custosos, etc.',
    inputSchema: {
      type: 'object',
      properties: {
        scope: {
          type: 'string',
          description: 'Escopo do scan: "full" para tudo, "catalog" so Unity Catalog, "jobs" so jobs, "pipelines" so pipelines',
          enum: ['full', 'catalog', 'jobs', 'pipelines'],
        },
        includeFindings: {
          type: 'string',
          description: 'Numero maximo de findings para retornar (default: 50)',
        },
      },
      required: [],
    },
  },
  {
    name: 'data_crawler_findings_by_type',
    description: 'Busca findings do crawler filtrados por tipo (ex: exposed_pii, no_owner_critical, undocumented_asset)',
    inputSchema: {
      type: 'object',
      properties: {
        findingType: {
          type: 'string',
          description: 'Tipo do finding para filtrar',
          enum: ['exposed_pii', 'no_owner_critical', 'undocumented_asset', 'cost_inefficient_job', 'stale_pipeline', 'external_without_location', 'orphaned_table'],
        },
        severity: {
          type: 'string',
          description: 'Severidade para filtrar: critical, warning, info',
          enum: ['critical', 'warning', 'info'],
        },
      },
      required: ['findingType'],
    },
  },
  {
    name: 'data_crawler_health_score',
    description: 'Retorna o health score atual do ecossistema Databricks baseado no ultimo scan do crawler',
    inputSchema: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
]

type McpCrawlerToolName = 'data_crawler_scan' | 'data_crawler_findings_by_type' | 'data_crawler_health_score'

let lastCrawlerReport: CrawlerReport | null = null

export async function executeCrawlerMcpTool(
  toolName: McpCrawlerToolName,
  input: Record<string, string>,
): Promise<{ content: Array<{ type: string; text: string }>; isError?: boolean }> {
  const startTime = Date.now()

  try {
    let result: { content: Array<{ type: string; text: string }>; isError?: boolean }

    if (toolName === 'data_crawler_scan') {
      const report = await runCrawlerScan()
      lastCrawlerReport = report

      const maxFindings = parseInt(input.includeFindings || '50', 10)
      const findingsText = report.findings.slice(0, maxFindings).map((f: CrawlerFinding) =>
        `- [${f.severity.toUpperCase()}] ${f.title}\n  Entity: ${f.entity}\n  ${f.description}\n  Recomendacao: ${f.recommendation}`,
      ).join('\n\n')

      result = {
        content: [
          {
            type: 'text',
            text: `# Data Crawler Scan Report\n\n` +
              `## Health Score: ${report.summary.healthScore}/100\n\n` +
              `## Scope\n` +
              `- Catalogs: ${report.scope.catalogs}\n` +
              `- Schemas: ${report.scope.schemas}\n` +
              `- Tables: ${report.scope.tables}\n` +
              `- Volumes: ${report.scope.volumes}\n` +
              `- Jobs: ${report.scope.jobs}\n` +
              `- Pipelines: ${report.scope.pipelines}\n\n` +
              `## Summary\n` +
              `- Total Findings: ${report.summary.totalFindings}\n` +
              `- Critical: ${report.summary.critical}\n` +
              `- Warnings: ${report.summary.warnings}\n` +
              `- Info: ${report.summary.info}\n\n` +
              `## Findings (primeiros ${maxFindings})\n\n${findingsText || 'Nenhum finding.'}\n\n` +
              `Scan concluido em ${(report.durationMs / 1000).toFixed(1)}s`,
          },
        ],
      }
    } else if (toolName === 'data_crawler_findings_by_type') {
      if (!lastCrawlerReport) {
        const report = await runCrawlerScan()
        lastCrawlerReport = report
      }

      const findings = lastCrawlerReport!.findings.filter((f: CrawlerFinding) => f.type === input.findingType)
      const filtered = input.severity ? findings.filter((f: CrawlerFinding) => f.severity === input.severity) : findings

      result = {
        content: [
          {
            type: 'text',
            text: `# Findings: ${input.findingType}${input.severity ? ` (${input.severity})` : ''}\n\n` +
              `Total: ${filtered.length}\n\n` +
              filtered.map((f: CrawlerFinding) =>
                `- ${f.title}\n  Entity: ${f.entity}\n  ${f.description}\n  Recomendacao: ${f.recommendation}`,
              ).join('\n\n') || 'Nenhum finding encontrado.',
          },
        ],
      }
    } else if (toolName === 'data_crawler_health_score') {
      if (!lastCrawlerReport) {
        const report = await runCrawlerScan()
        lastCrawlerReport = report
      }

      const score = lastCrawlerReport!.summary.healthScore
      const status = score >= 80 ? 'SAUDAVEL' : score >= 50 ? 'ATENCAO' : 'CRITICO'

      result = {
        content: [
          {
            type: 'text',
            text: `# Health Score do Ecossistema Databricks\n\n` +
              `**Score:** ${score}/100\n` +
              `**Status:** ${status}\n\n` +
              `**Resumo:**\n` +
              `- Critical: ${lastCrawlerReport!.summary.critical}\n` +
              `- Warnings: ${lastCrawlerReport!.summary.warnings}\n` +
              `- Info: ${lastCrawlerReport!.summary.info}\n` +
              `- Total Findings: ${lastCrawlerReport!.summary.totalFindings}\n\n` +
              `Ultimo scan: ${new Date(lastCrawlerReport!.crawledAt).toLocaleString('pt-BR')}`,
          },
        ],
      }
    } else {
      result = { content: [{ type: 'text', text: `Unknown tool: ${toolName}` }], isError: true }
    }

    recordPulseEvent({
      type: 'mcp_tool_call',
      source: 'analytics-mcp-crawler',
      payload: { tool: toolName, input, durationMs: Date.now() - startTime },
      metadata: {
        tool_id: `mcp:crawler:${toolName}`,
        tool_name: toolName,
        execution_mode: 'executed',
        success: true,
        duration_ms: Date.now() - startTime,
      },
    })

    return result
  } catch (error) {
    recordPulseEvent({
      type: 'mcp_tool_call',
      source: 'analytics-mcp-crawler',
      payload: { tool: toolName, input, error: error instanceof Error ? error.message : 'Unknown', durationMs: Date.now() - startTime },
      metadata: {
        tool_id: `mcp:crawler:${toolName}`,
        tool_name: toolName,
        execution_mode: 'executed',
        success: false,
        duration_ms: Date.now() - startTime,
        error: error instanceof Error ? error.message : 'Unknown',
      },
    })

    return {
      content: [{ type: 'text', text: `Error executing ${toolName}: ${error instanceof Error ? error.message : 'Unknown'}` }],
      isError: true,
    }
  }
}
