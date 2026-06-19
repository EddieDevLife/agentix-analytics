import type {
  DatabricksConnectionConfig,
  DatabricksConnectionStatus,
  DatabricksSqlPreviewRequest,
  UnityCatalogInfo,
  UnitySchemaInfo,
  TableInfo,
  VolumeInfo,
  JobInfo,
  RunInfo,
  PipelineInfo,
  PipelineStatus,
  PipelineUpdate,
} from '@/lib/databricks/types'

const defaultConfig: DatabricksConnectionConfig = {
  id: 'default-databricks',
  name: 'Default Databricks Workspace',
  hostEnvVar: 'DATABRICKS_HOST',
  tokenEnvVar: 'DATABRICKS_TOKEN',
  warehouseIdEnvVar: 'DATABRICKS_SQL_WAREHOUSE_ID',
  catalog: process.env.DATABRICKS_CATALOG,
  schema: process.env.DATABRICKS_SCHEMA,
  enabled: true,
}

export function getDatabricksConnectionStatus(): DatabricksConnectionStatus {
  const missingEnvVars = [
    defaultConfig.hostEnvVar,
    defaultConfig.tokenEnvVar,
    defaultConfig.warehouseIdEnvVar,
  ].filter((envVar) => !process.env[envVar])

  const host = process.env[defaultConfig.hostEnvVar]

  return {
    config: defaultConfig,
    configured: missingEnvVars.length === 0,
    missingEnvVars,
    host: host ? redactHost(host) : undefined,
  }
}

export async function executeDatabricksStatement(request: DatabricksSqlPreviewRequest) {
  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    return {
      ok: false,
      mode: 'not_configured',
      error: 'Databricks environment variables are not configured.',
      missingEnvVars: status.missingEnvVars,
    }
  }

  const host = normalizeHost(process.env[defaultConfig.hostEnvVar]!)
  const token = process.env[defaultConfig.tokenEnvVar]!
  const warehouseId = process.env[defaultConfig.warehouseIdEnvVar]!

  const response = await fetch(`${host}/api/2.0/sql/statements`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      warehouse_id: warehouseId,
      statement: request.statement,
      catalog: request.catalog || defaultConfig.catalog,
      schema: request.schema || defaultConfig.schema,
      wait_timeout: request.waitTimeout || '10s',
      disposition: 'INLINE',
      format: 'JSON_ARRAY',
    }),
  })

  const data = await response.json().catch(() => ({}))

  return {
    ok: response.ok,
    mode: 'executed',
    httpStatus: response.status,
    statementId: data.statement_id,
    status: data.status,
    manifest: data.manifest,
    result: data.result,
    error: response.ok ? undefined : String(data.message || data.error_code || 'Databricks request failed.'),
    raw: data,
  }
}

function normalizeHost(host: string): string {
  return host.trim().replace(/\/+$/, '')
}

function redactHost(host: string): string {
  try {
    return new URL(normalizeHost(host)).host
  } catch {
    return 'configured'
  }
}

function getAuthHeaders(): { authorization: string; 'Content-Type': string } {
  const token = process.env.DATABRICKS_TOKEN!
  return {
    authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }
}

function getBaseUrl(): string {
  const host = normalizeHost(process.env.DATABRICKS_HOST!)
  return `${host}/api/2.1/unity-catalog`
}

export async function listUnityCatalogs(): Promise<{
  ok: boolean
  catalogs: UnityCatalogInfo[]
  error?: string
}> {
  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    return { ok: false, catalogs: [], error: 'Databricks not configured.' }
  }

  try {
    const baseUrl = getBaseUrl().replace('/unity-catalog', '')
    const response = await fetch(`${baseUrl}/api/2.1/unity-catalog/catalogs`, {
      headers: getAuthHeaders(),
    })
    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      return {
        ok: false,
        catalogs: [],
        error: String(data.message || data.error_code || 'Failed to list catalogs.'),
      }
    }

    return {
      ok: true,
      catalogs: Array.isArray(data.catalogs) ? data.catalogs : [],
    }
  } catch (error) {
    return {
      ok: false,
      catalogs: [],
      error: error instanceof Error ? error.message : 'Unknown error.',
    }
  }
}

export async function listUnitySchemas(catalogName: string): Promise<{
  ok: boolean
  schemas: UnitySchemaInfo[]
  error?: string
}> {
  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    return { ok: false, schemas: [], error: 'Databricks not configured.' }
  }

  try {
    const baseUrl = getBaseUrl().replace('/unity-catalog', '')
    const response = await fetch(
      `${baseUrl}/api/2.1/unity-catalog/schemas?catalog_name=${encodeURIComponent(catalogName)}`,
      { headers: getAuthHeaders() },
    )
    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      return {
        ok: false,
        schemas: [],
        error: String(data.message || data.error_code || 'Failed to list schemas.'),
      }
    }

    return {
      ok: true,
      schemas: Array.isArray(data.schemas) ? data.schemas : [],
    }
  } catch (error) {
    return {
      ok: false,
      schemas: [],
      error: error instanceof Error ? error.message : 'Unknown error.',
    }
  }
}

export async function listUnityTables(catalogName: string, schemaName: string): Promise<{
  ok: boolean
  tables: TableInfo[]
  error?: string
}> {
  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    return { ok: false, tables: [], error: 'Databricks not configured.' }
  }

  try {
    const baseUrl = getBaseUrl().replace('/unity-catalog', '')
    const response = await fetch(
      `${baseUrl}/api/2.1/unity-catalog/tables?catalog_name=${encodeURIComponent(catalogName)}&schema_name=${encodeURIComponent(schemaName)}`,
      { headers: getAuthHeaders() },
    )
    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      return {
        ok: false,
        tables: [],
        error: String(data.message || data.error_code || 'Failed to list tables.'),
      }
    }

    return {
      ok: true,
      tables: Array.isArray(data.tables) ? data.tables : [],
    }
  } catch (error) {
    return {
      ok: false,
      tables: [],
      error: error instanceof Error ? error.message : 'Unknown error.',
    }
  }
}

export async function getUnityTableDetails(catalogName: string, schemaName: string, tableName: string): Promise<{
  ok: boolean
  table?: TableInfo
  error?: string
}> {
  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    return { ok: false, error: 'Databricks not configured.' }
  }

  try {
    const baseUrl = getBaseUrl().replace('/unity-catalog', '')
    const fullName = `${catalogName}.${schemaName}.${tableName}`
    const response = await fetch(
      `${baseUrl}/api/2.1/unity-catalog/tables/${encodeURIComponent(fullName)}`,
      { headers: getAuthHeaders() },
    )
    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      return {
        ok: false,
        error: String(data.message || data.error_code || 'Failed to get table details.'),
      }
    }

    return { ok: true, table: data }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unknown error.',
    }
  }
}

export async function listUnityVolumes(catalogName: string, schemaName: string): Promise<{
  ok: boolean
  volumes: VolumeInfo[]
  error?: string
}> {
  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    return { ok: false, volumes: [], error: 'Databricks not configured.' }
  }

  try {
    const baseUrl = getBaseUrl().replace('/unity-catalog', '')
    const response = await fetch(
      `${baseUrl}/api/2.1/unity-catalog/volumes?catalog_name=${encodeURIComponent(catalogName)}&schema_name=${encodeURIComponent(schemaName)}`,
      { headers: getAuthHeaders() },
    )
    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      return {
        ok: false,
        volumes: [],
        error: String(data.message || data.error_code || 'Failed to list volumes.'),
      }
    }

    return {
      ok: true,
      volumes: Array.isArray(data.volumes) ? data.volumes : [],
    }
  } catch (error) {
    return {
      ok: false,
      volumes: [],
      error: error instanceof Error ? error.message : 'Unknown error.',
    }
  }
}

// Databricks Jobs API functions

export async function listDatabricksJobs(limit?: number): Promise<{
  ok: boolean
  jobs: JobInfo[]
  totalCount?: number
  hasMore?: boolean
  error?: string
}> {
  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    return { ok: false, jobs: [], error: 'Databricks not configured.' }
  }

  try {
    const baseUrl = getBaseUrl().replace('/unity-catalog', '')
    const response = await fetch(`${baseUrl}/api/2.2/jobs/list`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ limit: limit || 50, expand_tasks: true }),
    })
    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      return {
        ok: false,
        jobs: [],
        error: String(data.message || data.error_code || 'Failed to list jobs.'),
      }
    }

    return {
      ok: true,
      jobs: Array.isArray(data.jobs) ? data.jobs : [],
      totalCount: data.total_count,
      hasMore: data.has_more,
    }
  } catch (error) {
    return {
      ok: false,
      jobs: [],
      error: error instanceof Error ? error.message : 'Unknown error.',
    }
  }
}

export async function getDatabricksJob(jobId: number): Promise<{
  ok: boolean
  job?: JobInfo
  error?: string
}> {
  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    return { ok: false, error: 'Databricks not configured.' }
  }

  try {
    const baseUrl = getBaseUrl().replace('/unity-catalog', '')
    const response = await fetch(`${baseUrl}/api/2.2/jobs/get?job_id=${jobId}`, {
      headers: getAuthHeaders(),
    })
    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      return {
        ok: false,
        error: String(data.message || data.error_code || 'Failed to get job.'),
      }
    }

    return { ok: true, job: data }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unknown error.',
    }
  }
}

export async function listDatabricksJobRuns(jobId?: number, limit?: number): Promise<{
  ok: boolean
  runs: RunInfo[]
  totalCount?: number
  hasMore?: boolean
  error?: string
}> {
  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    return { ok: false, runs: [], error: 'Databricks not configured.' }
  }

  try {
    const baseUrl = getBaseUrl().replace('/unity-catalog', '')
    const requestBody: Record<string, unknown> = { limit: limit || 25, expand_tasks: true }
    if (jobId) requestBody.job_id = jobId

    const response = await fetch(`${baseUrl}/api/2.2/jobs/runs/list`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(requestBody),
    })
    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      return {
        ok: false,
        runs: [],
        error: String(data.message || data.error_code || 'Failed to list runs.'),
      }
    }

    return {
      ok: true,
      runs: Array.isArray(data.runs) ? data.runs : [],
      totalCount: data.total_count,
      hasMore: data.has_more,
    }
  } catch (error) {
    return {
      ok: false,
      runs: [],
      error: error instanceof Error ? error.message : 'Unknown error.',
    }
  }
}

export async function getDatabricksJobRun(runId: number): Promise<{
  ok: boolean
  run?: RunInfo
  error?: string
}> {
  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    return { ok: false, error: 'Databricks not configured.' }
  }

  try {
    const baseUrl = getBaseUrl().replace('/unity-catalog', '')
    const response = await fetch(`${baseUrl}/api/2.2/jobs/runs/get?run_id=${runId}&include_history=true`, {
      headers: getAuthHeaders(),
    })
    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      return {
        ok: false,
        error: String(data.message || data.error_code || 'Failed to get run.'),
      }
    }

    return { ok: true, run: data }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unknown error.',
    }
  }
}

export async function runDatabricksJobNow(jobId: number, parameters?: Record<string, string>): Promise<{
  ok: boolean
  runId?: number
  error?: string
}> {
  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    return { ok: false, error: 'Databricks not configured.' }
  }

  try {
    const baseUrl = getBaseUrl().replace('/unity-catalog', '')
    const requestBody: Record<string, unknown> = { job_id: jobId }
    if (parameters) {
      requestBody.notebook_params = parameters
    }

    const response = await fetch(`${baseUrl}/api/2.2/jobs/run-now`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(requestBody),
    })
    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      return {
        ok: false,
        error: String(data.message || data.error_code || 'Failed to run job.'),
      }
    }

    return { ok: true, runId: data.run_id }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unknown error.',
    }
  }
}

// Databricks Pipelines API functions

export async function listDatabricksPipelines(maxResults?: number): Promise<{
  ok: boolean
  pipelines: PipelineStatus[]
  nextPageToken?: string
  error?: string
}> {
  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    return { ok: false, pipelines: [], error: 'Databricks not configured.' }
  }

  try {
    const baseUrl = getBaseUrl().replace('/unity-catalog', '')
    const max = maxResults || 25
    const response = await fetch(`${baseUrl}/api/2.0/pipelines?max_results=${max}`, {
      headers: getAuthHeaders(),
    })
    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      return {
        ok: false,
        pipelines: [],
        error: String(data.message || data.error_code || 'Failed to list pipelines.'),
      }
    }

    return {
      ok: true,
      pipelines: Array.isArray(data.statuses) ? data.statuses : [],
      nextPageToken: data.next_page_token,
    }
  } catch (error) {
    return {
      ok: false,
      pipelines: [],
      error: error instanceof Error ? error.message : 'Unknown error.',
    }
  }
}

export async function getDatabricksPipeline(pipelineId: string): Promise<{
  ok: boolean
  pipeline?: PipelineInfo
  error?: string
}> {
  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    return { ok: false, error: 'Databricks not configured.' }
  }

  try {
    const baseUrl = getBaseUrl().replace('/unity-catalog', '')
    const response = await fetch(`${baseUrl}/api/2.0/pipelines/${encodeURIComponent(pipelineId)}`, {
      headers: getAuthHeaders(),
    })
    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      return {
        ok: false,
        error: String(data.message || data.error_code || 'Failed to get pipeline.'),
      }
    }

    return { ok: true, pipeline: data }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unknown error.',
    }
  }
}

export async function listDatabricksPipelineUpdates(pipelineId: string, maxResults?: number): Promise<{
  ok: boolean
  updates: PipelineUpdate[]
  nextPageToken?: string
  error?: string
}> {
  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    return { ok: false, updates: [], error: 'Databricks not configured.' }
  }

  try {
    const baseUrl = getBaseUrl().replace('/unity-catalog', '')
    const max = maxResults || 25
    const response = await fetch(
      `${baseUrl}/api/2.0/pipelines/${encodeURIComponent(pipelineId)}/updates?max_results=${max}`,
      { headers: getAuthHeaders() },
    )
    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      return {
        ok: false,
        updates: [],
        error: String(data.message || data.error_code || 'Failed to list pipeline updates.'),
      }
    }

    return {
      ok: true,
      updates: Array.isArray(data.updates) ? data.updates : [],
      nextPageToken: data.next_page_token,
    }
  } catch (error) {
    return {
      ok: false,
      updates: [],
      error: error instanceof Error ? error.message : 'Unknown error.',
    }
  }
}

export async function startDatabricksPipeline(pipelineId: string, fullRefresh?: boolean): Promise<{
  ok: boolean
  error?: string
}> {
  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    return { ok: false, error: 'Databricks not configured.' }
  }

  try {
    const baseUrl = getBaseUrl().replace('/unity-catalog', '')
    const response = await fetch(
      `${baseUrl}/api/2.0/pipelines/${encodeURIComponent(pipelineId)}/start`,
      {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ full_refresh: fullRefresh || false }),
      },
    )

    if (!response.ok) {
      const data = await response.json().catch(() => ({}))
      return {
        ok: false,
        error: String(data.message || data.error_code || 'Failed to start pipeline.'),
      }
    }

    return { ok: true }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unknown error.',
    }
  }
}

export async function stopDatabricksPipeline(pipelineId: string): Promise<{
  ok: boolean
  error?: string
}> {
  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    return { ok: false, error: 'Databricks not configured.' }
  }

  try {
    const baseUrl = getBaseUrl().replace('/unity-catalog', '')
    const response = await fetch(
      `${baseUrl}/api/2.0/pipelines/${encodeURIComponent(pipelineId)}/stop`,
      { method: 'POST', headers: getAuthHeaders() },
    )

    if (!response.ok) {
      const data = await response.json().catch(() => ({}))
      return {
        ok: false,
        error: String(data.message || data.error_code || 'Failed to stop pipeline.'),
      }
    }

    return { ok: true }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unknown error.',
    }
  }
}
