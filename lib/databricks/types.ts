export type DatabricksConnectionConfig = {
  id: string
  name: string
  hostEnvVar: string
  tokenEnvVar: string
  warehouseIdEnvVar: string
  catalog?: string
  schema?: string
  enabled: boolean
}

export type DatabricksConnectionStatus = {
  config: DatabricksConnectionConfig
  configured: boolean
  missingEnvVars: string[]
  host?: string
}

export type DatabricksSqlPreviewRequest = {
  statement: string
  catalog?: string
  schema?: string
  confirmed?: boolean
  waitTimeout?: string
}

export type DatabricksAiExtractPreviewRequest = {
  sourceType: 'text' | 'table'
  text?: string
  tableName?: string
  contentColumn?: string
  extractionSchema: string
  instructions?: string
  catalog?: string
  schema?: string
  limit?: number
  enableCitations?: boolean
  enableConfidenceScores?: boolean
  confirmed?: boolean
}

export type DatabricksSqlValidation = {
  safe: boolean
  errors: string[]
  warnings: string[]
  normalizedStatement: string
}

// Unity Catalog types

export type UnityCatalogInfo = {
  name: string
  comment?: string
  owner?: string
  metastore_id?: string
}

export type UnitySchemaInfo = {
  catalog_name: string
  name: string
  comment?: string
  owner?: string
  full_name: string
  metastore_id?: string
}

export type TableColumnInfo = {
  name: string
  type: string
  comment?: string
  nullable?: boolean
  partition_index?: number
}

export type TableInfo = {
  catalog_name: string
  schema_name: string
  name: string
  table_type: 'MANAGED' | 'EXTERNAL' | 'VIEW' | 'MATERIALIZED_VIEW' | 'STREAMING_TABLE' | 'FOREIGN'
  data_source_format?: string
  comment?: string
  owner?: string
  full_name: string
  columns?: TableColumnInfo[]
  storage_location?: string
  view_definition?: string
  metastore_id?: string
  created_at?: number
  updated_at?: number
}

export type VolumeInfo = {
  catalog_name: string
  schema_name: string
  name: string
  volume_type: 'MANAGED' | 'EXTERNAL'
  comment?: string
  owner?: string
  full_name: string
  storage_location: string
  metastore_id?: string
  created_at?: number
  updated_at?: number
}

export type UnityCatalogListResponse = {
  catalogs?: UnityCatalogInfo[]
  next_page_token?: string
}

export type UnitySchemaListResponse = {
  schemas?: UnitySchemaInfo[]
  next_page_token?: string
}

export type UnityTableListResponse = {
  tables?: TableInfo[]
  next_page_token?: string
}

export type UnityVolumeListResponse = {
  volumes?: VolumeInfo[]
  next_page_token?: string
}

export type UnityCatalogNodeType = 'catalog' | 'schema' | 'table' | 'volume'

export type UnityCatalogTreeItem = {
  id: string
  type: UnityCatalogNodeType
  name: string
  fullName: string
  comment?: string
  tableType?: TableInfo['table_type']
  volumeType?: VolumeInfo['volume_type']
  columns?: TableColumnInfo[]
  storageLocation?: string
  viewDefinition?: string
  owner?: string
  createdAt?: number
  updatedAt?: number
  loaded: boolean
  children?: UnityCatalogTreeItem[]
}

// Databricks Jobs types

export type JobLifeCycleState = 'PENDING' | 'RUNNING' | 'TERMINATING' | 'TERMINATED' | 'SKIPPED' | 'INTERNAL_ERROR'
export type JobResultState = 'SUCCESS' | 'FAILED' | 'TIMEDOUT' | 'CANCELED'
export type JobTrigger = 'ONE_TIME' | 'SCHEDULE' | 'REPAIR' | 'RETRY' | 'JOB_RUN'

export type JobTask = {
  task_key: string
  description?: string
  depends_on?: { task_key: string }[]
  spark_python_task?: { python_file: string; parameters?: string[] }
  notebook_task?: { notebook_path: string; base_parameters?: Record<string, string> }
  sql_task?: { file?: { path: string }; query?: { query_text: string }; warehouse_id?: string }
  dbt_task?: { commands: string[]; catalog?: string; schema?: string }
  existing_cluster_id?: string
  new_cluster?: Record<string, unknown>
  libraries?: Record<string, unknown>[]
}

export type JobInfo = {
  job_id: number
  creator_user_name?: string
  run_as_user_name?: string
  name: string
  description?: string
  created_time?: number
  format?: string
  tasks?: JobTask[]
  job_clusters?: Record<string, unknown>[]
  max_concurrent_runs?: number
  timeout_seconds?: number
  email_notifications?: { on_start?: string[]; on_success?: string[]; on_failure?: string[] }
  schedule?: { quartz_cron_expression: string; timezone_id: string; pause_status: string }
  run_as?: { user_name?: string; service_principal_name?: string }
  settings?: Record<string, unknown>
}

export type RunTaskState = {
  life_cycle_state: JobLifeCycleState
  result_state?: JobResultState
  state_message?: string
}

export type RunTask = {
  run_id: number
  task_key: string
  state: RunTaskState
  cluster_instance?: { cluster_id: string; spark_context_id: string }
  start_time?: number
  end_time?: number
  setup_duration?: number
  execution_duration?: number
  libraries?: Record<string, unknown>[]
}

export type RunState = {
  life_cycle_state: JobLifeCycleState
  result_state?: JobResultState
  state_message?: string
}

export type RunInfo = {
  job_id: number
  run_id: number
  creator_user_name?: string
  number_in_job?: number
  original_attempt_run_id?: number
  state: RunState
  schedule?: { quartz_cron_expression: string; timezone_id: string; pause_status: string }
  tasks?: RunTask[]
  start_time?: number
  end_time?: number
  setup_duration?: number
  execution_duration?: number
  trigger?: JobTrigger
  run_page_url?: string
  run_name?: string
}

export type JobListResponse = {
  jobs?: JobInfo[]
  total_count?: number
  has_more?: boolean
}

export type RunListResponse = {
  runs?: RunInfo[]
  has_more?: boolean
  next_page_token?: string
  prev_page_token?: string
  total_count?: number
}

// Databricks Pipelines (Delta Live Tables / LakeFlow) types

export type PipelineState = 'IDLE' | 'RUNNING' | 'RECOVERING' | 'STOPPING' | 'DEGRADED' | 'FAILED' | 'DELETED' | 'FIXING' | 'STARTING' | 'RESETTING'
export type PipelineHealth = 'HEALTHY' | 'UNHEALTHY' | 'DEGRADED'
export type PipelineUpdateState = 'QUEUED' | 'WAITING_FOR_RESOURCES' | 'INITIALIZING' | 'SETTING_UP_TABLES' | 'IMPORTING' | 'RUNNING' | 'STOPPING' | 'COMPLETED' | 'FAILED' | 'CANCELED'

export type PipelineStatus = {
  pipeline_id: string
  name: string
  state: PipelineState
  last_modified?: number
  health: PipelineHealth
  cluster_id?: string
  creator_user_name?: string
}

export type PipelineInfo = {
  pipeline_id: string
  name: string
  storage?: string
  libraries?: { notebook?: { path: string }; file?: { path: string }; jar?: { path: string }; maven?: { coordinates: string } }[]
  clusters?: { label: string; num_workers?: number; spark_version?: string; node_type_id?: string }[]
  continuous?: boolean
  development?: boolean
  edition?: string
  channel?: string
  photon?: boolean
  catalog?: string
  target?: string
  serverless?: boolean
  configuration?: Record<string, string>
  creator_user_name?: string
  state: PipelineState
  health: PipelineHealth
  last_modified?: number
  cluster_id?: string
}

export type PipelineUpdate = {
  update_id: string
  pipeline_id: string
  state: PipelineUpdateState
  creation_time?: number
  trigger?: { full_refresh?: boolean }
  config?: Record<string, unknown>
  release?: string
  error?: string
}

export type PipelineListResponse = {
  statuses?: PipelineStatus[]
  next_page_token?: string
}

export type PipelineUpdatesResponse = {
  updates?: PipelineUpdate[]
  next_page_token?: string
}
