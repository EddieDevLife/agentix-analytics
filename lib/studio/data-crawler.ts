import {
  listUnityCatalogs,
  listUnitySchemas,
  listUnityTables,
  listUnityVolumes,
  listDatabricksJobs,
  listDatabricksPipelines,
  getDatabricksConnectionStatus,
} from '@/lib/databricks/client'
import type { TableInfo, JobInfo, PipelineStatus } from '@/lib/databricks/types'

export type CrawlerFindingType =
  | 'exposed_pii'
  | 'orphaned_table'
  | 'undocumented_asset'
  | 'cost_inefficient_job'
  | 'stale_pipeline'
  | 'external_without_location'
  | 'no_owner_critical'

export type CrawlerFindingSeverity = 'info' | 'warning' | 'critical'

export type CrawlerFinding = {
  id: string
  type: CrawlerFindingType
  severity: CrawlerFindingSeverity
  title: string
  description: string
  entity: string
  entityType: 'table' | 'schema' | 'job' | 'pipeline' | 'volume' | 'catalog'
  evidence: Record<string, unknown>
  recommendation: string
}

export type CrawlerReport = {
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

const piiKeywords = [
  'email', 'e_mail', 'mail_address', 'mailaddress',
  'phone', 'telefone', 'celular', 'mobile', 'tel_',
  'ssn', 'social_security', 'socialsecurity',
  'cpf', 'cnpj', 'rg', 'cpf_hash', 'cnpj_hash',
  'password', 'senha', 'passwd', 'pwd', 'pass_hash',
  'credit_card', 'cartao', 'card_number', 'cc_number',
  'birth_date', 'data_nascimento', 'dob', 'dt_nasc',
  'address', 'endereco', 'logradouro', 'street_address',
  'ip_address', 'ipaddress', 'remote_addr', 'client_ip',
  'api_key', 'secret', 'auth_token', 'token', 'access_token',
  'name', 'nome_completo', 'full_name', 'customer_name',
  'tax_id', 'vat', 'document_number', 'driver_license',
]

function containsPii(text: string): boolean {
  const normalized = text.toLowerCase().replace(/[-_]/g, '_')
  return piiKeywords.some((keyword) => normalized.includes(keyword))
}

function analyzeTableForCrawler(table: TableInfo, catalogName: string, schemaName: string): CrawlerFinding[] {
  const findings: CrawlerFinding[] = []
  const fullName = `${catalogName}.${schemaName}.${table.name}`

  // PII Detection
  if (table.columns) {
    const piiColumns = table.columns.filter((col) => containsPii(col.name))
    if (piiColumns.length > 0) {
      findings.push({
        id: `crawler:pii:${fullName}`,
        type: 'exposed_pii',
        severity: piiColumns.length >= 3 ? 'critical' : 'warning',
        title: `PII exposto em ${table.name}`,
        description: `${piiColumns.length} coluna(s) com dados pessoais detectados: ${piiColumns.map((c) => c.name).join(', ')}.`,
        entity: fullName,
        entityType: 'table',
        evidence: {
          piiColumns: piiColumns.map((c) => ({ name: c.name, type: c.type })),
          tableType: table.table_type,
          owner: table.owner || 'none',
        },
        recommendation: 'Classificar colunas PII e aplicar mascaramento ou criptografia. Verificar conformidade LGPD/GDPR.',
      })
    }
  }

  // No Owner
  if (!table.owner) {
    findings.push({
      id: `crawler:no_owner:${fullName}`,
      type: 'no_owner_critical',
      severity: 'critical',
      title: `Tabela critica sem owner: ${table.name}`,
      description: `A tabela ${fullName} nao possui owner definido no Unity Catalog.`,
      entity: fullName,
      entityType: 'table',
      evidence: {
        tableType: table.table_type,
        columnsCount: table.columns?.length || 0,
      },
      recommendation: 'Atribuir um owner responsavel imediatamente via ALTER TABLE ... OWNER TO.',
    })
  }

  // No Documentation
  if (!table.comment) {
    findings.push({
      id: `crawler:undoc:${fullName}`,
      type: 'undocumented_asset',
      severity: 'info',
      title: `Ativo sem documentacao: ${table.name}`,
      description: `A tabela ${fullName} nao possui descricao ou comentario.`,
      entity: fullName,
      entityType: 'table',
      evidence: { tableType: table.table_type },
      recommendation: 'Documentar o proposito e uso esperado da tabela.',
    })
  }

  // External without location
  if (table.table_type === 'EXTERNAL' && !table.storage_location) {
    findings.push({
      id: `crawler:ext_noloc:${fullName}`,
      type: 'external_without_location',
      severity: 'critical',
      title: `Tabela externa sem localizacao: ${table.name}`,
      description: `A tabela externa ${fullName} nao possui storage_location configurado.`,
      entity: fullName,
      entityType: 'table',
      evidence: { tableType: table.table_type },
      recommendation: 'Configurar o storage_location ou converter para tabela gerenciada.',
    })
  }

  return findings
}

function analyzeJobForCrawler(job: JobInfo): CrawlerFinding[] {
  const findings: CrawlerFinding[] = []
  const jobName = job.name || `job_${job.job_id}`

  // Cost inefficient: high concurrency without schedule
  if (job.max_concurrent_runs && job.max_concurrent_runs > 3 && !job.schedule) {
    findings.push({
      id: `crawler:cost_job:${job.job_id}`,
      type: 'cost_inefficient_job',
      severity: 'warning',
      title: `Job com custo potencialmente elevado: ${jobName}`,
      description: `O job permite ${job.max_concurrent_runs} execucoes concorrentes mas nao esta agendado.`,
      entity: jobName,
      entityType: 'job',
      evidence: {
        maxConcurrentRuns: job.max_concurrent_runs,
        hasSchedule: !!job.schedule,
        creatorUserName: job.creator_user_name,
      },
      recommendation: 'Revisar configuracao de concorrencia ou agendar o job para evitar execucoes desnecessarias.',
    })
  }

  // No documentation
  if (!job.description) {
    findings.push({
      id: `crawler:undoc_job:${job.job_id}`,
      type: 'undocumented_asset',
      severity: 'info',
      title: `Job sem documentacao: ${jobName}`,
      description: `O job ${jobName} nao possui descricao.`,
      entity: jobName,
      entityType: 'job',
      evidence: { creatorUserName: job.creator_user_name },
      recommendation: 'Documentar o proposito e entrada/saida esperada do job.',
    })
  }

  return findings
}

function analyzePipelineForCrawler(pipeline: PipelineStatus): CrawlerFinding[] {
  const findings: CrawlerFinding[] = []
  const pipelineName = pipeline.name || `pipeline_${pipeline.pipeline_id}`

  // Stale pipeline: not healthy
  if (pipeline.health === 'UNHEALTHY' || pipeline.state === 'FAILED') {
    findings.push({
      id: `crawler:stale_pl:${pipeline.pipeline_id}`,
      type: 'stale_pipeline',
      severity: 'critical',
      title: `Pipeline em estado critico: ${pipelineName}`,
      description: `O pipeline esta com saude ${pipeline.health} e estado ${pipeline.state}.`,
      entity: pipelineName,
      entityType: 'pipeline',
      evidence: {
        health: pipeline.health,
        state: pipeline.state,
        lastModified: pipeline.last_modified,
        clusterId: pipeline.cluster_id,
      },
      recommendation: 'Investigar logs do pipeline e reiniciar ou corrigir a configuracao.',
    })
  }

  return findings
}

export async function runCrawlerScan(): Promise<CrawlerReport> {
  const startTime = Date.now()

  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    return {
      crawledAt: new Date().toISOString(),
      durationMs: Date.now() - startTime,
      scope: { catalogs: 0, schemas: 0, tables: 0, volumes: 0, jobs: 0, pipelines: 0 },
      summary: { totalFindings: 0, critical: 0, warnings: 0, info: 0, healthScore: 100 },
      findings: [],
    }
  }

  const allFindings: CrawlerFinding[] = []
  let totalCatalogs = 0
  let totalSchemas = 0
  let totalTables = 0
  let totalVolumes = 0

  // Crawl Unity Catalog
  const catalogsResult = await listUnityCatalogs()
  if (catalogsResult.ok) {
    totalCatalogs = catalogsResult.catalogs.length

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
              const tableFindings = analyzeTableForCrawler(table, catalog.name, schema.name)
              allFindings.push(...tableFindings)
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

  // Crawl Jobs
  let totalJobs = 0
  const jobsResult = await listDatabricksJobs(100)
  if (jobsResult.ok && jobsResult.jobs) {
    totalJobs = jobsResult.jobs.length
    for (const job of jobsResult.jobs) {
      const jobFindings = analyzeJobForCrawler(job)
      allFindings.push(...jobFindings)
    }
  }

  // Crawl Pipelines
  let totalPipelines = 0
  const pipelinesResult = await listDatabricksPipelines(50)
  if (pipelinesResult.ok && pipelinesResult.pipelines) {
    totalPipelines = pipelinesResult.pipelines.length
    for (const pipeline of pipelinesResult.pipelines) {
      const pipelineFindings = analyzePipelineForCrawler(pipeline)
      allFindings.push(...pipelineFindings)
    }
  }

  // Calculate summary
  const critical = allFindings.filter((f) => f.severity === 'critical').length
  const warnings = allFindings.filter((f) => f.severity === 'warning').length
  const info = allFindings.filter((f) => f.severity === 'info').length

  let healthScore = 100
  healthScore -= critical * 20
  healthScore -= warnings * 8
  healthScore -= info * 2
  healthScore = Math.max(0, Math.min(100, healthScore))

  return {
    crawledAt: new Date().toISOString(),
    durationMs: Date.now() - startTime,
    scope: {
      catalogs: totalCatalogs,
      schemas: totalSchemas,
      tables: totalTables,
      volumes: totalVolumes,
      jobs: totalJobs,
      pipelines: totalPipelines,
    },
    summary: {
      totalFindings: allFindings.length,
      critical,
      warnings,
      info,
      healthScore,
    },
    findings: allFindings.sort((a, b) => {
      const order = { critical: 0, warning: 1, info: 2 }
      return order[a.severity] - order[b.severity]
    }),
  }
}
