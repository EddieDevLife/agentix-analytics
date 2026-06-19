export { AGENTIX_CONTRACT_VERSION } from './contracts'

export type ToolKind = 'internal' | 'mcp' | 'databricks'

export type ToolDefinition = {
  id: string
  name: string
  description: string
  kind: ToolKind
  serverId?: string
  inputSchema?: Record<string, unknown>
  dangerous?: boolean
}

export type DatabricksToolDefinition = ToolDefinition & {
  kind: 'databricks'
  toolType: 'ai_extract' | 'sql_preview' | 'unity_catalog_list' | 'unity_catalog_details' | 'job_run' | 'job_list' | 'pipeline_start' | 'pipeline_stop' | 'pipeline_list'
}

export type PromptTemplate = {
  id: string
  name: string
  content: string
  variables: string[]
}

export type McpTransport = 'http' | 'stdio' | 'mock' | 'internal'

export type McpServerConfig = {
  id: string
  name: string
  transport: McpTransport
  endpoint?: string
  command?: string
  credentialEnvVar?: string
  enabled: boolean
}

export type McpToolDefinition = ToolDefinition & {
  kind: 'mcp'
  serverId: string
}

export type AgentDefinition = {
  id: string
  humanName: string
  role: string
  goal: string
  prompt: string
  tools: string[]
  dependsOn: string[]
}

export type WorkflowEdge = {
  id: string
  from: string
  to: string
}

export type AgentWorkflow = {
  schemaVersion?: 'agentix.contracts.v1'
  id: string
  name: string
  agents: AgentDefinition[]
  edges: WorkflowEdge[]
  mcpServers: McpServerConfig[]
}

export type HiveRunRequest = {
  schemaVersion: 'agentix.contracts.v1'
  workflow: AgentWorkflow
  input: string
  mode: 'preview' | 'execute'
  workflowId?: string
}

export type WorkflowValidation = {
  schemaVersion?: 'agentix.contracts.v1'
  valid: boolean
  errors: string[]
  warnings: string[]
  executionOrder: string[]
}
