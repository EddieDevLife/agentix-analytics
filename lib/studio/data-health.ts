import {
  listUnityCatalogs,
  listUnitySchemas,
  listUnityTables,
  listUnityVolumes,
  listDatabricksJobs,
  listDatabricksJobRuns,
  listDatabricksPipelines,
  getDatabricksConnectionStatus,
} from '@/lib/databricks/client'
import type {
  TableInfo,
  JobInfo,
  RunInfo,
  PipelineStatus,
} from '@/lib/databricks/types'

export type HealthIssueType =
  | 'no_owner'
  | 'no_description'
  | 'potential_pii'
  | 'orphaned_table'
  | 'failing_job'
  | 'unhealthy_pipeline'
  | 'no_recent_runs'
  | 'external_table_no_location'
  | 'high_job_concurrency'
  | 'deprecated_pipeline_channel'

export type HealthIssueSeverity = 'low' | 'medium' | 'high' | 'critical'

export type HealthIssue = {
  id: string
  type: HealthIssueType
  severity: HealthIssueSeverity
  title: string
  description: string
  affectedEntity: string
  entityType: 'table' | 'schema' | 'job' | 'pipeline' | 'volume'
  recommendation: string
}

export type DataHealthReport = {
  generatedAt: string
  connectionStatus: boolean
  summary: {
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
    healthScore: number // 0-100
  }
  issues: HealthIssue[]
  byCategory: Record<string, { count: number; issues: HealthIssue[] }>
}

const piiPatterns = [
  /email/i, /e-mail/i, /mail_address/i,
  /phone/i, /telefone/i, /celular/i, /mobile/i,
  /ssn/i, /social_security/i,
  /cpf/i, /cnpj/i, /rg/i, /cpf_hash/i,
  /password/i, /senha/i, /passwd/i, /pwd/i,
  /credit_card/i, /cartao/i, /card_number/i,
  /birth_date/i, /data_nascimento/i, /dob/i,
  /address/i, /endereco/i, /logradouro/i,
  /ip_address/i, /ipaddress/i, /remote_addr/i,
  /token/i, /api_key/i, /secret/i, /auth_token/i,
  /name/i, /nome_completo/i, /full_name/i,
  /tax_id/i, /vat/i, /document_number/i,
]

function detectPiiColumns(table: TableInfo): string[] {
  if (!table.columns) return []
  return table.columns
    .filter((col) => piiPatterns.some((pattern) => pattern.test(col.name)))
    .map((col) => col.name)
}

function analyzeTable(table: TableInfo, catalogName: string, schemaName: string): HealthIssue[] {
  const issues: HealthIssue[] = []
  const fullName = `${catalogName}.${schemaName}.${table.name}`

  // No owner
  if (!table.owner) {
    issues.push({
      id: `no_owner:${fullName}`,
      type: 'no_owner',
      severity: 'medium',
      title: `Tabela sem owner: ${table.name}`,
      description: `A tabela ${fullName} nao possui owner definido no Unity Catalog.`,
      affectedEntity: fullName,
      entityType: 'table',
      recommendation: 'Defina um owner responsavel para a tabela via ALTER TABLE ... OWNER TO.',
    })
  }

  // No description
  if (!table.comment) {
    issues.push({
      id: `no_desc:${fullName}`,
      type: 'no_description',
      severity: 'low',
      title: `Tabela sem descricao: ${table.name}`,
      description: `A tabela ${fullName} nao possui descricao ou comentario documentado.`,
      affectedEntity: fullName,
      entityType: 'table',
      recommendation: 'Adicione um comentario a tabela para documentar seu proposito.',
    })
  }

  // PII detection
  const piiColumns = detectPiiColumns(table)
  if (piiColumns.length > 0) {
    issues.push({
      id: `pii:${fullName}`,
      type: 'potential_pii',
      severity: piiColumns.length >= 3 ? 'critical' : 'high',
      title: `PII potencial detectado em ${table.name} (${piiColumns.length} colunas)`,
      description: `A tabela ${fullName} possui colunas que parecem conter dados pessoais: ${piiColumns.join(', ')}.`,
      affectedEntity: fullName,
      entityType: 'table',
      recommendation: 'Verifique se estas colunas estao classificadas e protegidas conforme a LGPD/GDPR. Aplique mascaramento ou criptografia se necessario.',
    })
  }

  // External table without location
  if (table.table_type === 'EXTERNAL' && !table.storage_location) {
    issues.push({
      id: `no_location:${fullName}`,
      type: 'external_table_no_location',
      severity: 'high',
      title: `Tabela externa sem localizacao: ${table.name}`,
      description: `A tabela externa ${fullName} nao possui storage_location definido.`,
      affectedEntity: fullName,
      entityType: 'table',
      recommendation: 'Verifique se a localizacao de armazenamento esta configurada corretamente.',
    })
  }

  return issues
}

function analyzeJob(job: JobInfo, runs: RunInfo[]): HealthIssue[] {
  const issues: HealthIssue[] = []
  const jobName = job.name || `job_${job.job_id}`

  // Failing job - check recent runs for failures
  const failedRuns = runs.filter(
    (run) => run.state.result_state === 'FAILED' || run.state.life_cycle_state === 'INTERNAL_ERROR',
  )

  if (failedRuns.length > 0 && runs.length > 0) {
    const failRate = failedRuns.length / runs.length
    const severity: HealthIssueSeverity = failRate >= 0.8 ? 'critical' : failRate >= 0.5 ? 'high' : 'medium'

    issues.push({
      id: `failing_job:${job.job_id}`,
      type: 'failing_job',
      severity,
      title: `Job com falhas recorrentes: ${jobName}`,
      description: `O job ${jobName} falhou em ${failedRuns.length} de ${runs.length} execucoes recentes (${(failRate * 100).toFixed(0)}% falha).`,
      affectedEntity: jobName,
      entityType: 'job',
      recommendation: 'Analise os logs das execucoes falhas e verifique se ha problemas de dados, codigo ou infraestrutura.',
    })
  }

  // No recent runs
  if (runs.length === 0 && !job.schedule) {
    issues.push({
      id: `no_runs:${job.job_id}`,
      type: 'no_recent_runs',
      severity: 'low',
      title: `Job sem execucoes recentes: ${jobName}`,
      description: `O job ${jobName} nao possui execucoes recentes e nao esta agendado.`,
      affectedEntity: jobName,
      entityType: 'job',
      recommendation: 'Verifique se este job ainda e necessario ou se pode ser removido.',
    })
  }

  // High concurrency
  if (job.max_concurrent_runs && job.max_concurrent_runs > 5) {
    issues.push({
      id: `high_concurrency:${job.job_id}`,
      type: 'high_job_concurrency',
      severity: 'medium',
      title: `Alta concorrencia no job: ${jobName}`,
      description: `O job ${jobName} permite ate ${job.max_concurrent_runs} execucoes concorrentes.`,
      affectedEntity: jobName,
      entityType: 'job',
      recommendation: 'Revise se o nivel de concorrencia esta adequado para evitar conflitos de dados ou custos excessivos.',
    })
  }

  return issues
}

function analyzePipeline(pipeline: PipelineStatus): HealthIssue[] {
  const issues: HealthIssue[] = []
  const pipelineName = pipeline.name || `pipeline_${pipeline.pipeline_id}`

  // Unhealthy pipeline
  if (pipeline.health === 'UNHEALTHY' || pipeline.health === 'DEGRADED') {
    issues.push({
      id: `unhealthy_pipeline:${pipeline.pipeline_id}`,
      type: 'unhealthy_pipeline',
      severity: pipeline.health === 'UNHEALTHY' ? 'critical' : 'high',
      title: `Pipeline com saude comprometida: ${pipelineName}`,
      description: `O pipeline ${pipelineName} esta com status de saude: ${pipeline.health}. Estado atual: ${pipeline.state}.`,
      affectedEntity: pipelineName,
      entityType: 'pipeline',
      recommendation: 'Investigue os logs do pipeline e verifique se ha falhas de processamento ou recursos insuficientes.',
    })
  }

  // Deprecated or stopped state
  if (pipeline.state === 'FAILED' || pipeline.state === 'STOPPING' || pipeline.state === 'DELETED') {
    issues.push({
      id: `stopped_pipeline:${pipeline.pipeline_id}`,
      type: 'unhealthy_pipeline',
      severity: 'high',
      title: `Pipeline parado ou falho: ${pipelineName}`,
      description: `O pipeline ${pipelineName} esta no estado ${pipeline.state}.`,
      affectedEntity: pipelineName,
      entityType: 'pipeline',
      recommendation: 'Reinicie o pipeline ou investigue a causa da parada.',
    })
  }

  return issues
}

export async function generateDataHealthReport(): Promise<DataHealthReport> {
  const connectionStatus = getDatabricksConnectionStatus()
  if (!connectionStatus.configured) {
    return {
      generatedAt: new Date().toISOString(),
      connectionStatus: false,
      summary: {
        totalTables: 0,
        totalSchemas: 0,
        totalJobs: 0,
        totalPipelines: 0,
        totalVolumes: 0,
        totalIssues: 0,
        criticalIssues: 0,
        highIssues: 0,
        mediumIssues: 0,
        lowIssues: 0,
        healthScore: 100,
      },
      issues: [],
      byCategory: {},
    }
  }

  const allIssues: HealthIssue[] = []
  let totalTables = 0
  let totalSchemas = 0
  let totalVolumes = 0

  // Analyze Unity Catalog
  const catalogsResult = await listUnityCatalogs()
  if (catalogsResult.ok) {
    for (const catalog of catalogsResult.catalogs) {
      const schemasResult = await listUnitySchemas(catalog.name)
      if (schemasResult.ok) {
        totalSchemas += schemasResult.schemas.length

        for (const schema of schemasResult.schemas) {
          // Tables
          const tablesResult = await listUnityTables(catalog.name, schema.name)
          if (tablesResult.ok) {
            totalTables += tablesResult.tables.length

            for (const table of tablesResult.tables) {
              const tableIssues = analyzeTable(table, catalog.name, schema.name)
              allIssues.push(...tableIssues)
            }
          }

          // Volumes
          const volumesResult = await listUnityVolumes(catalog.name, schema.name)
          if (volumesResult.ok) {
            totalVolumes += volumesResult.volumes.length
          }
        }
      }
    }
  }

  // Analyze Jobs
  const jobsResult = await listDatabricksJobs(50)
  let totalJobs = 0
  if (jobsResult.ok && jobsResult.jobs) {
    totalJobs = jobsResult.jobs.length

    // Get recent runs for all jobs
    const runsResult = await listDatabricksJobRuns(undefined, 10)
    const runsByJob: Record<number, RunInfo[]> = {}
    if (runsResult.ok && runsResult.runs) {
      for (const run of runsResult.runs) {
        if (!runsByJob[run.job_id]) runsByJob[run.job_id] = []
        runsByJob[run.job_id].push(run)
      }
    }

    for (const job of jobsResult.jobs) {
      const jobRuns = runsByJob[job.job_id] || []
      const jobIssues = analyzeJob(job, jobRuns)
      allIssues.push(...jobIssues)
    }
  }

  // Analyze Pipelines
  const pipelinesResult = await listDatabricksPipelines(25)
  let totalPipelines = 0
  if (pipelinesResult.ok && pipelinesResult.pipelines) {
    totalPipelines = pipelinesResult.pipelines.length
    for (const pipeline of pipelinesResult.pipelines) {
      const pipelineIssues = analyzePipeline(pipeline)
      allIssues.push(...pipelineIssues)
    }
  }

  // Calculate summary
  const criticalIssues = allIssues.filter((i) => i.severity === 'critical').length
  const highIssues = allIssues.filter((i) => i.severity === 'high').length
  const mediumIssues = allIssues.filter((i) => i.severity === 'medium').length
  const lowIssues = allIssues.filter((i) => i.severity === 'low').length
  const totalIssues = allIssues.length

  // Health score calculation (100 = perfect, deductions per issue)
  let healthScore = 100
  healthScore -= criticalIssues * 15
  healthScore -= highIssues * 8
  healthScore -= mediumIssues * 3
  healthScore -= lowIssues * 1
  healthScore = Math.max(0, Math.min(100, healthScore))

  // Group by category
  const byCategory: Record<string, { count: number; issues: HealthIssue[] }> = {}
  for (const issue of allIssues) {
    const category = issue.type
    if (!byCategory[category]) byCategory[category] = { count: 0, issues: [] }
    byCategory[category].count++
    byCategory[category].issues.push(issue)
  }

  return {
    generatedAt: new Date().toISOString(),
    connectionStatus: true,
    summary: {
      totalTables,
      totalSchemas,
      totalJobs,
      totalPipelines,
      totalVolumes,
      totalIssues,
      criticalIssues,
      highIssues,
      mediumIssues,
      lowIssues,
      healthScore,
    },
    issues: allIssues.sort((a, b) => {
      const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 }
      return severityOrder[a.severity] - severityOrder[b.severity]
    }),
    byCategory,
  }
}
