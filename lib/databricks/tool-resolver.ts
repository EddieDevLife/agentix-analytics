import type { DatabricksToolDefinition } from '@/lib/agentix/types'
import {
  executeDatabricksStatement,
  listUnityCatalogs,
  listUnitySchemas,
  listUnityTables,
  listUnityVolumes,
  getUnityTableDetails,
  listDatabricksJobs,
  listDatabricksJobRuns,
  runDatabricksJobNow,
  listDatabricksPipelines,
  startDatabricksPipeline,
  stopDatabricksPipeline,
  getDatabricksConnectionStatus,
} from '@/lib/databricks/client'
import { buildAiExtractSql, validateReadonlySql, validateAiExtractRequest } from '@/lib/databricks/sql'
import { recordAndSendPulseEvent, type PulseEventType } from '@/lib/pulse/events'

const databricksTools: DatabricksToolDefinition[] = [
  {
    id: 'databricks:ai_extract',
    name: 'databricks_ai_extract',
    description: 'Generates and executes ai_extract SQL on Databricks for structured information extraction.',
    kind: 'databricks',
    toolType: 'ai_extract',
    inputSchema: {
      type: 'object',
      properties: {
        sourceType: { type: 'string', enum: ['text', 'table'] },
        text: { type: 'string', description: 'Text to extract from (if sourceType=text)' },
        tableName: { type: 'string', description: 'Table name (if sourceType=table)' },
        contentColumn: { type: 'string', description: 'Content column (if sourceType=table)' },
        extractionSchema: { type: 'string', description: 'JSON schema for extraction' },
        instructions: { type: 'string', description: 'Global instructions for ai_extract' },
        enableCitations: { type: 'boolean' },
        enableConfidenceScores: { type: 'boolean' },
        limit: { type: 'number' },
      },
      required: ['sourceType', 'extractionSchema'],
    },
    dangerous: false,
  },
  {
    id: 'databricks:sql_preview',
    name: 'databricks_sql_preview',
    description: 'Executes a read-only SQL query on Databricks SQL Warehouse.',
    kind: 'databricks',
    toolType: 'sql_preview',
    inputSchema: {
      type: 'object',
      properties: {
        statement: { type: 'string', description: 'SQL statement to execute' },
        catalog: { type: 'string' },
        schema: { type: 'string' },
      },
      required: ['statement'],
    },
    dangerous: true,
  },
  {
    id: 'databricks:unity_catalog_list',
    name: 'databricks_unity_catalog_list',
    description: 'Lists catalogs, schemas, tables or volumes in Unity Catalog.',
    kind: 'databricks',
    toolType: 'unity_catalog_list',
    inputSchema: {
      type: 'object',
      properties: {
        listType: { type: 'string', enum: ['catalogs', 'schemas', 'tables', 'volumes'] },
        catalogName: { type: 'string' },
        schemaName: { type: 'string' },
      },
      required: ['listType'],
    },
    dangerous: false,
  },
  {
    id: 'databricks:unity_catalog_details',
    name: 'databricks_unity_catalog_details',
    description: 'Gets details of a specific table in Unity Catalog.',
    kind: 'databricks',
    toolType: 'unity_catalog_details',
    inputSchema: {
      type: 'object',
      properties: {
        catalogName: { type: 'string' },
        schemaName: { type: 'string' },
        tableName: { type: 'string' },
      },
      required: ['catalogName', 'schemaName', 'tableName'],
    },
    dangerous: false,
  },
  {
    id: 'databricks:job_list',
    name: 'databricks_job_list',
    description: 'Lists Databricks jobs and their recent runs.',
    kind: 'databricks',
    toolType: 'job_list',
    inputSchema: {
      type: 'object',
      properties: {
        jobId: { type: 'number', description: 'Optional job ID to filter runs' },
        limit: { type: 'number' },
      },
    },
    dangerous: false,
  },
  {
    id: 'databricks:job_run',
    name: 'databricks_job_run',
    description: 'Triggers a Databricks job execution now.',
    kind: 'databricks',
    toolType: 'job_run',
    inputSchema: {
      type: 'object',
      properties: {
        jobId: { type: 'number' },
        parameters: { type: 'object', description: 'Notebook parameters as key-value pairs' },
      },
      required: ['jobId'],
    },
    dangerous: true,
  },
  {
    id: 'databricks:pipeline_list',
    name: 'databricks_pipeline_list',
    description: 'Lists Databricks Delta Live Tables pipelines.',
    kind: 'databricks',
    toolType: 'pipeline_list',
    inputSchema: {
      type: 'object',
      properties: {
        maxResults: { type: 'number' },
      },
    },
    dangerous: false,
  },
  {
    id: 'databricks:pipeline_start',
    name: 'databricks_pipeline_start',
    description: 'Starts a Databricks Delta Live Tables pipeline.',
    kind: 'databricks',
    toolType: 'pipeline_start',
    inputSchema: {
      type: 'object',
      properties: {
        pipelineId: { type: 'string' },
        fullRefresh: { type: 'boolean' },
      },
      required: ['pipelineId'],
    },
    dangerous: true,
  },
  {
    id: 'databricks:pipeline_stop',
    name: 'databricks_pipeline_stop',
    description: 'Stops a running Databricks Delta Live Tables pipeline.',
    kind: 'databricks',
    toolType: 'pipeline_stop',
    inputSchema: {
      type: 'object',
      properties: {
        pipelineId: { type: 'string' },
      },
      required: ['pipelineId'],
    },
    dangerous: true,
  },
]

export function listDatabricksTools(): DatabricksToolDefinition[] {
  return databricksTools
}

export function getDatabricksTool(toolId: string): DatabricksToolDefinition | undefined {
  return databricksTools.find((t) => t.id === toolId)
}

export type DatabricksToolResult = {
  ok: boolean
  tool: DatabricksToolDefinition
  output?: Record<string, unknown> | string
  error?: string
  sqlGenerated?: string
  executionMode?: 'dry_run' | 'executed'
}

export async function executeDatabricksTool(
  toolId: string,
  input: Record<string, unknown>,
  confirmed: boolean = false,
): Promise<DatabricksToolResult> {
  const tool = getDatabricksTool(toolId)
  if (!tool) {
    return {
      ok: false,
      tool: databricksTools[0],
      error: `Tool ${toolId} not found.`,
    }
  }

  const status = getDatabricksConnectionStatus()
  if (!status.configured) {
    recordAndSendPulseEvent({
      type: 'databricks_tool_call',
      source: 'analytics-tool-resolver',
      payload: { toolId, input: redactSensitive(input), action: 'not_configured' },
      metadata: { tool_id: toolId, tool_name: tool.name, success: false, error: 'Databricks not configured' },
    })
    return { ok: false, tool, error: 'Databricks not configured.', executionMode: 'dry_run' }
  }

  // Dangerous tools require explicit confirmation
  if (tool.dangerous && !confirmed) {
    recordAndSendPulseEvent({
      type: 'databricks_tool_call',
      source: 'analytics-tool-resolver',
      payload: { toolId, input: redactSensitive(input), action: 'confirmation_required' },
      metadata: { tool_id: toolId, tool_name: tool.name, success: false, error: 'Confirmation required' },
    })
    return {
      ok: false,
      tool,
      error: 'Tool requires explicit confirmation before execution.',
    }
  }

  const startTime = Date.now()
  let result: DatabricksToolResult

  switch (tool.toolType) {
    case 'ai_extract':
      result = await executeAiExtract(input)
      break
    case 'sql_preview':
      result = await executeSqlPreview(input)
      break
    case 'unity_catalog_list':
      result = await executeUnityCatalogList(input)
      break
    case 'unity_catalog_details':
      result = await executeUnityCatalogDetails(input)
      break
    case 'job_list':
      result = await executeJobList(input)
      break
    case 'job_run':
      result = await executeJobRun(input, confirmed)
      break
    case 'pipeline_list':
      result = await executePipelineList(input)
      break
    case 'pipeline_start':
      result = await executePipelineStart(input, confirmed)
      break
    case 'pipeline_stop':
      result = await executePipelineStop(input, confirmed)
      break
    default:
      result = { ok: false, tool, error: `Unsupported tool type: ${tool.toolType}` }
  }

  // Record Pulse event
  const eventType = getEventTypeFromToolType(tool.toolType)
  recordAndSendPulseEvent({
    type: eventType,
    source: 'analytics-tool-resolver',
    payload: {
      toolId,
      input: redactSensitive(input),
      output: result.output,
      sqlGenerated: result.sqlGenerated,
    },
    metadata: {
      tool_id: toolId,
      tool_name: tool.name,
      execution_mode: result.executionMode,
      success: result.ok,
      error: result.error,
      duration_ms: Date.now() - startTime,
    },
  })

  return result
}

function getEventTypeFromToolType(toolType: DatabricksToolDefinition['toolType']): PulseEventType {
  switch (toolType) {
    case 'ai_extract':
      return 'databricks_ai_extract'
    case 'sql_preview':
      return 'databricks_sql_execute'
    case 'job_run':
      return 'databricks_job_run'
    case 'pipeline_start':
      return 'databricks_pipeline_start'
    case 'pipeline_stop':
      return 'databricks_pipeline_stop'
    default:
      return 'databricks_tool_call'
  }
}

function redactSensitive(input: Record<string, unknown>): Record<string, unknown> {
  const redacted = { ...input }
  if ('token' in redacted) redacted.token = '[REDACTED]'
  if ('password' in redacted) redacted.password = '[REDACTED]'
  return redacted
}

async function executeAiExtract(input: Record<string, unknown>): Promise<DatabricksToolResult> {
  const tool = getDatabricksTool('databricks:ai_extract')!
  const sourceType = input.sourceType as 'text' | 'table' | undefined
  const extractionSchema = String(input.extractionSchema || '{}')

  const validationErrors = validateAiExtractRequest({
    sourceType: sourceType || 'text',
    text: input.text as string | undefined,
    tableName: input.tableName as string | undefined,
    contentColumn: input.contentColumn as string | undefined,
    extractionSchema: extractionSchema,
  })

  if (validationErrors.length > 0) {
    return { ok: false, tool, error: validationErrors.join('; ') }
  }

  const sql = buildAiExtractSql({
    sourceType: sourceType || 'text',
    text: input.text as string | undefined,
    tableName: input.tableName as string | undefined,
    contentColumn: input.contentColumn as string | undefined,
    extractionSchema,
    instructions: input.instructions as string | undefined,
    limit: input.limit as number | undefined,
    enableCitations: Boolean(input.enableCitations),
    enableConfidenceScores: Boolean(input.enableConfidenceScores),
  })

  return {
    ok: true,
    tool,
    output: { message: 'SQL generated successfully. Use sql_preview to execute.' },
    sqlGenerated: sql,
    executionMode: 'dry_run',
  }
}

async function executeSqlPreview(input: Record<string, unknown>): Promise<DatabricksToolResult> {
  const tool = getDatabricksTool('databricks:sql_preview')!
  const statement = String(input.statement || '')

  if (!statement.trim()) {
    return { ok: false, tool, error: 'SQL statement is required.' }
  }

  const sqlValidation = validateReadonlySql(statement)
  if (!sqlValidation.safe) {
    return { ok: false, tool, error: sqlValidation.errors.join('; ') }
  }

  const result = await executeDatabricksStatement({
    statement,
    catalog: input.catalog as string | undefined,
    schema: input.schema as string | undefined,
    confirmed: true,
  })

  return {
    ok: result.ok,
    tool,
    output: result.ok ? result : undefined,
    error: result.ok ? undefined : result.error,
    sqlGenerated: statement,
    executionMode: result.ok ? 'executed' : 'dry_run',
  }
}

async function executeUnityCatalogList(input: Record<string, unknown>): Promise<DatabricksToolResult> {
  const tool = getDatabricksTool('databricks:unity_catalog_list')!
  const listType = input.listType as string | undefined

  if (!listType) {
    return { ok: false, tool, error: 'listType is required.' }
  }

  switch (listType) {
    case 'catalogs': {
      const result = await listUnityCatalogs()
      return {
        ok: result.ok,
        tool,
        output: result.ok ? { catalogs: result.catalogs } : undefined,
        error: result.error,
        executionMode: 'executed',
      }
    }
    case 'schemas': {
      const catalogName = String(input.catalogName || '')
      if (!catalogName) {
        return { ok: false, tool, error: 'catalogName is required for schemas.' }
      }
      const result = await listUnitySchemas(catalogName)
      return {
        ok: result.ok,
        tool,
        output: result.ok ? { catalog: catalogName, schemas: result.schemas } : undefined,
        error: result.error,
        executionMode: 'executed',
      }
    }
    case 'tables': {
      const catalogName = String(input.catalogName || '')
      const schemaName = String(input.schemaName || '')
      if (!catalogName || !schemaName) {
        return { ok: false, tool, error: 'catalogName and schemaName are required for tables.' }
      }
      const result = await listUnityTables(catalogName, schemaName)
      return {
        ok: result.ok,
        tool,
        output: result.ok ? { catalog: catalogName, schema: schemaName, tables: result.tables } : undefined,
        error: result.error,
        executionMode: 'executed',
      }
    }
    case 'volumes': {
      const catalogName = String(input.catalogName || '')
      const schemaName = String(input.schemaName || '')
      if (!catalogName || !schemaName) {
        return { ok: false, tool, error: 'catalogName and schemaName are required for volumes.' }
      }
      const result = await listUnityVolumes(catalogName, schemaName)
      return {
        ok: result.ok,
        tool,
        output: result.ok ? { catalog: catalogName, schema: schemaName, volumes: result.volumes } : undefined,
        error: result.error,
        executionMode: 'executed',
      }
    }
    default:
      return { ok: false, tool, error: `Unknown listType: ${listType}` }
  }
}

async function executeUnityCatalogDetails(input: Record<string, unknown>): Promise<DatabricksToolResult> {
  const tool = getDatabricksTool('databricks:unity_catalog_details')!
  const catalogName = String(input.catalogName || '')
  const schemaName = String(input.schemaName || '')
  const tableName = String(input.tableName || '')

  if (!catalogName || !schemaName || !tableName) {
    return { ok: false, tool, error: 'catalogName, schemaName and tableName are required.' }
  }

  const result = await getUnityTableDetails(catalogName, schemaName, tableName)
  return {
    ok: result.ok,
    tool,
    output: result.ok ? { table: result.table } : undefined,
    error: result.error,
    executionMode: 'executed',
  }
}

async function executeJobList(input: Record<string, unknown>): Promise<DatabricksToolResult> {
  const tool = getDatabricksTool('databricks:job_list')!
  const jobId = input.jobId as number | undefined
  const limit = input.limit as number | undefined

  if (jobId) {
    const result = await listDatabricksJobRuns(jobId, limit)
    return {
      ok: result.ok,
      tool,
      output: result.ok ? { jobId, runs: result.runs, totalCount: result.totalCount } : undefined,
      error: result.error,
      executionMode: 'executed',
    }
  }

  const result = await listDatabricksJobs(limit)
  return {
    ok: result.ok,
    tool,
    output: result.ok ? { jobs: result.jobs, totalCount: result.totalCount } : undefined,
    error: result.error,
    executionMode: 'executed',
  }
}

async function executeJobRun(input: Record<string, unknown>, confirmed: boolean): Promise<DatabricksToolResult> {
  const tool = getDatabricksTool('databricks:job_run')!
  const jobId = input.jobId as number | undefined

  if (!jobId) {
    return { ok: false, tool, error: 'jobId is required.' }
  }

  if (!confirmed) {
    return { ok: false, tool, error: 'Job execution requires explicit confirmation.' }
  }

  const parameters = input.parameters as Record<string, string> | undefined
  const result = await runDatabricksJobNow(jobId, parameters)

  return {
    ok: result.ok,
    tool,
    output: result.ok ? { jobId, runId: result.runId } : undefined,
    error: result.error,
    executionMode: result.ok ? 'executed' : 'dry_run',
  }
}

async function executePipelineList(input: Record<string, unknown>): Promise<DatabricksToolResult> {
  const tool = getDatabricksTool('databricks:pipeline_list')!
  const maxResults = input.maxResults as number | undefined

  const result = await listDatabricksPipelines(maxResults)
  return {
    ok: result.ok,
    tool,
    output: result.ok ? { pipelines: result.pipelines } : undefined,
    error: result.error,
    executionMode: 'executed',
  }
}

async function executePipelineStart(input: Record<string, unknown>, confirmed: boolean): Promise<DatabricksToolResult> {
  const tool = getDatabricksTool('databricks:pipeline_start')!
  const pipelineId = input.pipelineId as string | undefined

  if (!pipelineId) {
    return { ok: false, tool, error: 'pipelineId is required.' }
  }

  if (!confirmed) {
    return { ok: false, tool, error: 'Pipeline start requires explicit confirmation.' }
  }

  const fullRefresh = Boolean(input.fullRefresh)
  const result = await startDatabricksPipeline(pipelineId, fullRefresh)

  return {
    ok: result.ok,
    tool,
    output: result.ok ? { pipelineId, action: 'started' } : undefined,
    error: result.error,
    executionMode: result.ok ? 'executed' : 'dry_run',
  }
}

async function executePipelineStop(input: Record<string, unknown>, confirmed: boolean): Promise<DatabricksToolResult> {
  const tool = getDatabricksTool('databricks:pipeline_stop')!
  const pipelineId = input.pipelineId as string | undefined

  if (!pipelineId) {
    return { ok: false, tool, error: 'pipelineId is required.' }
  }

  if (!confirmed) {
    return { ok: false, tool, error: 'Pipeline stop requires explicit confirmation.' }
  }

  const result = await stopDatabricksPipeline(pipelineId)

  return {
    ok: result.ok,
    tool,
    output: result.ok ? { pipelineId, action: 'stopped' } : undefined,
    error: result.error,
    executionMode: result.ok ? 'executed' : 'dry_run',
  }
}
