import type { McpServerConfig, McpToolDefinition } from '@/lib/agentix/types'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import {
  startStdioServer,
  stopStdioServer,
  callStdioTool,
  listSessions,
  getSession,
  getServerHealth,
} from './client'
import { crawlerMcpTools } from './crawler-tools'
import { buildAgentixAuthHeaders } from '@/lib/security/agentix-auth'

const defaultServers: McpServerConfig[] = [
  {
    id: 'mock-data-platform',
    name: 'Mock Data Platform',
    transport: 'mock',
    enabled: true,
  },
  {
    id: 'mock-governance',
    name: 'Mock Governance Catalog',
    transport: 'mock',
    enabled: true,
  },
  {
    id: 'analytics-crawler',
    name: 'Analytics Data Crawler',
    transport: 'internal',
    enabled: true,
  },
]

const mockTools: Record<string, McpToolDefinition[]> = {
  'mock-data-platform': [
    {
      id: 'mcp:mock-data-platform:list_datasets',
      name: 'list_datasets',
      description: 'Lista datasets disponiveis no ambiente de dados.',
      kind: 'mcp',
      serverId: 'mock-data-platform',
      inputSchema: { type: 'object', properties: { domain: { type: 'string' } } },
    },
    {
      id: 'mcp:mock-data-platform:run_quality_check',
      name: 'run_quality_check',
      description: 'Simula uma checagem de qualidade em uma tabela.',
      kind: 'mcp',
      serverId: 'mock-data-platform',
      inputSchema: { type: 'object', properties: { table: { type: 'string' } }, required: ['table'] },
    },
  ],
  'mock-governance': [
    {
      id: 'mcp:mock-governance:lookup_owner',
      name: 'lookup_owner',
      description: 'Consulta owner e criticidade de um ativo de dados.',
      kind: 'mcp',
      serverId: 'mock-governance',
      inputSchema: { type: 'object', properties: { asset: { type: 'string' } }, required: ['asset'] },
    },
    {
      id: 'mcp:mock-governance:open_contract_review',
      name: 'open_contract_review',
      description: 'Prepara uma solicitacao de revisao de contrato de dados sem envia-la.',
      kind: 'mcp',
      serverId: 'mock-governance',
      inputSchema: { type: 'object', properties: { contract: { type: 'string' } } },
      dangerous: true,
    },
  ],
  'analytics-crawler': crawlerMcpTools.map((tool) => ({
    id: `mcp:analytics-crawler:${tool.name}`,
    name: tool.name,
    description: tool.description,
    kind: 'mcp' as const,
    serverId: 'analytics-crawler',
    inputSchema: tool.inputSchema,
  })),
}

const globalRegistry = globalThis as typeof globalThis & {
  __agentixMcpServers?: McpServerConfig[]
}

function registry(): McpServerConfig[] {
  if (!globalRegistry.__agentixMcpServers) {
    globalRegistry.__agentixMcpServers = mergeServers(defaultServers, readPersistedServers())
  }
  return globalRegistry.__agentixMcpServers
}

export function listMcpServers(): McpServerConfig[] {
  return registry()
}

export function upsertMcpServer(server: McpServerConfig): McpServerConfig {
  const servers = registry()
  const transport = server.transport
  const normalized: McpServerConfig = {
    ...server,
    id: server.id.trim() || slugify(server.name),
    name: server.name.trim(),
    transport,
    endpoint: transport === 'http' ? normalizeHttpEndpoint(server.endpoint) : undefined,
    command: transport === 'stdio' ? normalizeStdioCommand(server.command) : undefined,
    credentialEnvVar: server.credentialEnvVar?.trim() || undefined,
    enabled: server.enabled ?? true,
  }
  const index = servers.findIndex((item) => item.id === normalized.id)
  if (index >= 0) servers[index] = normalized
  else servers.push(normalized)
  persistServers(servers)
  return normalized
}

export async function listMcpTools(serverId?: string): Promise<McpToolDefinition[]> {
  const servers = registry().filter((s) => s.enabled)
  const targetServers = serverId ? servers.filter((s) => s.id === serverId) : servers

  const allTools: McpToolDefinition[] = []

  for (const server of targetServers) {
    if (server.transport === 'mock') {
      const tools = mockTools[server.id] || []
      allTools.push(...tools)
    }

    if (server.transport === 'http' && server.endpoint) {
      const httpTools = await listHttpTools(server)
      allTools.push(...httpTools)
    }

    if (server.transport === 'stdio' && server.command) {
      const session = getSession(server.id)
      if (session && session.state === 'running') {
        allTools.push(...session.tools)
      }
    }
  }

  return allTools
}

export async function listMcpToolsByServer(): Promise<Array<{ serverId: string; serverName: string; tools: McpToolDefinition[] }>> {
  const servers = registry().filter((s) => s.enabled)
  const result: Array<{ serverId: string; serverName: string; tools: McpToolDefinition[] }> = []

  for (const server of servers) {
    let tools: McpToolDefinition[] = []

    if (server.transport === 'mock') {
      tools = mockTools[server.id] || []
    }

    if (server.transport === 'http' && server.endpoint) {
      tools = await listHttpTools(server)
    }

    if (server.transport === 'stdio' && server.command) {
      const session = getSession(server.id)
      if (session && session.state === 'running') {
        tools = session.tools
      }
    }

    result.push({ serverId: server.id, serverName: server.name, tools })
  }

  return result
}

export async function startMcpServer(serverId: string): Promise<{ ok: boolean; state?: string; error?: string; tools?: McpToolDefinition[] }> {
  const server = registry().find((s) => s.id === serverId)
  if (!server || !server.enabled) {
    return { ok: false, error: 'Server not found or disabled.' }
  }

  if (server.transport !== 'stdio') {
    return { ok: false, error: 'start operation only supported for stdio servers.' }
  }

  try {
    const session = await startStdioServer(server)
    return {
      ok: session.state === 'running',
      state: session.state,
      error: session.lastError || undefined,
      tools: session.tools,
    }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    }
  }
}

export async function stopMcpServer(serverId: string): Promise<{ ok: boolean; state?: string; error?: string }> {
  const server = registry().find((s) => s.id === serverId)
  if (!server) {
    return { ok: false, error: 'Server not found.' }
  }

  try {
    await stopStdioServer(serverId)
    return { ok: true, state: 'stopped' }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    }
  }
}

export function getMcpServerHealth(serverId: string) {
  return getServerHealth(serverId)
}

export function listAllMcpSessions() {
  return listSessions().map((session) => {
    const health = getServerHealth(session.server.id)
    return {
      serverId: session.server.id,
      serverName: session.server.name,
      transport: session.server.transport,
      state: session.state,
      toolsCount: session.tools.length,
      resourcesCount: session.resources.length,
      promptsCount: session.prompts.length,
      lastError: session.lastError,
      uptime: health.uptime,
      serverInfo: session.serverInfo,
    }
  })
}

export async function invokeMcpTool(params: {
  serverId: string
  toolId: string
  input: Record<string, unknown>
  confirmed?: boolean
}) {
  const tools = await listMcpTools(params.serverId)
  const tool = tools.find((item) => item.id === params.toolId)
  if (!tool) {
    return { ok: false, blocked: true, error: 'Tool not found or server disabled.' }
  }

  if (tool.dangerous && !params.confirmed) {
    return {
      ok: false,
      blocked: true,
      error: 'Tool marked as dangerous. Explicit confirmation is required.',
      tool,
    }
  }

  const server = registry().find((item) => item.id === params.serverId)
  if (server?.transport === 'mock') {
    return {
      ok: true,
      blocked: false,
      tool,
      output: {
        mode: 'mock',
        message: `Prepared mock result for ${tool.name}.`,
        input: params.input,
      },
    }
  }

  if (server?.transport === 'http' && server.endpoint) {
    if (!params.confirmed) {
      return {
        ok: false,
        blocked: true,
        error: 'HTTP MCP invocation requires explicit confirmation.',
        tool,
      }
    }

    return invokeHttpTool(server, tool, params.input)
  }

  if (server?.transport === 'stdio') {
    if (!params.confirmed) {
      return {
        ok: false,
        blocked: true,
        error: 'stdio MCP invocation requires explicit confirmation.',
        tool,
      }
    }

    return callStdioTool(server.id, tool.name, params.input)
  }

  if (server?.transport === 'internal' && server.id === 'analytics-crawler') {
    const { executeCrawlerMcpTool } = await import('./crawler-tools')
    const result = await executeCrawlerMcpTool(
      tool.name as 'data_crawler_scan' | 'data_crawler_findings_by_type' | 'data_crawler_health_score',
      params.input as Record<string, string>,
    )
    return {
      ok: !result.isError,
      blocked: false,
      tool,
      output: {
        mode: 'internal',
        content: result.content,
      },
    }
  }

  return {
    ok: false,
    blocked: true,
    error: 'Unsupported MCP transport.',
    tool,
  }
}

async function listHttpTools(server: McpServerConfig): Promise<McpToolDefinition[]> {
  const restTools = await fetchHttpToolsFromRest(server)
  if (restTools.length > 0) return restTools

  return fetchHttpToolsFromJsonRpc(server)
}

async function fetchHttpToolsFromRest(server: McpServerConfig): Promise<McpToolDefinition[]> {
  try {
    const url = endpointUrl(server.endpoint!, '/tools')
    const response = await fetch(url, {
      headers: {
        accept: 'application/json',
        ...mcpAuthHeaders(server, 'GET', url),
      },
    })
    if (!response.ok) return []
    const data = await response.json()
    return normalizeHttpTools(server, Array.isArray(data.tools) ? data.tools : [])
  } catch {
    return []
  }
}

async function fetchHttpToolsFromJsonRpc(server: McpServerConfig): Promise<McpToolDefinition[]> {
  try {
    const body = JSON.stringify({
      jsonrpc: '2.0',
      id: `agentix-tools-${Date.now()}`,
      method: 'tools/list',
    })
    const response = await fetch(server.endpoint!, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        accept: 'application/json',
        ...mcpAuthHeaders(server, 'POST', server.endpoint!, body),
      },
      body,
    })
    if (!response.ok) return []
    const data = await response.json()
    const tools = data?.result?.tools
    return normalizeHttpTools(server, Array.isArray(tools) ? tools : [])
  } catch {
    return []
  }
}

async function invokeHttpTool(
  server: McpServerConfig,
  tool: McpToolDefinition,
  input: Record<string, unknown>,
) {
  const jsonRpcResult = await invokeHttpToolJsonRpc(server, tool, input)
  if (jsonRpcResult) return jsonRpcResult

  return invokeHttpToolRest(server, tool, input)
}

async function invokeHttpToolJsonRpc(
  server: McpServerConfig,
  tool: McpToolDefinition,
  input: Record<string, unknown>,
) {
  try {
    const body = JSON.stringify({
      jsonrpc: '2.0',
      id: `agentix-call-${Date.now()}`,
      method: 'tools/call',
      params: {
        name: tool.name,
        arguments: input,
      },
    })
    const response = await fetch(server.endpoint!, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        accept: 'application/json',
        ...mcpAuthHeaders(server, 'POST', server.endpoint!, body),
      },
      body,
    })
    if (!response.ok) return null
    const data = await response.json()
    if (data?.error) {
      return {
        ok: false,
        blocked: false,
        tool,
        error: String(data.error.message || data.error),
        transport: 'http',
      }
    }
    return {
      ok: true,
      blocked: false,
      tool,
      output: data?.result ?? data,
      transport: 'http',
    }
  } catch {
    return null
  }
}

async function invokeHttpToolRest(
  server: McpServerConfig,
  tool: McpToolDefinition,
  input: Record<string, unknown>,
) {
  try {
    const url = endpointUrl(server.endpoint!, '/invoke')
    const body = JSON.stringify({
      toolId: tool.id,
      name: tool.name,
      input,
    })
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        accept: 'application/json',
        ...mcpAuthHeaders(server, 'POST', url, body),
      },
      body,
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      return {
        ok: false,
        blocked: false,
        tool,
        error: String(data.error || `HTTP MCP invocation failed with status ${response.status}.`),
        transport: 'http',
      }
    }
    return {
      ok: true,
      blocked: false,
      tool,
      output: data,
      transport: 'http',
    }
  } catch (error) {
    return {
      ok: false,
      blocked: false,
      tool,
      error: error instanceof Error ? error.message : 'HTTP MCP invocation failed.',
      transport: 'http',
    }
  }
}

function normalizeHttpTools(
  server: McpServerConfig,
  tools: Record<string, unknown>[],
): McpToolDefinition[] {
  return tools.map((tool) => ({
    id: String(tool.id || `mcp:${server.id}:${tool.name}`),
    name: String(tool.name || tool.id || 'unnamed_tool'),
    description: String(tool.description || 'HTTP MCP tool'),
    kind: 'mcp' as const,
    serverId: server.id,
    inputSchema: normalizeSchema(tool),
    dangerous: Boolean(tool.dangerous),
  }))
}

function normalizeSchema(tool: Record<string, unknown>): Record<string, unknown> | undefined {
  if (typeof tool.inputSchema === 'object' && tool.inputSchema) {
    return tool.inputSchema as Record<string, unknown>
  }
  if (typeof tool.input_schema === 'object' && tool.input_schema) {
    return tool.input_schema as Record<string, unknown>
  }
  return undefined
}

function mcpAuthHeaders(
  server: McpServerConfig,
  method: string,
  url: string,
  body?: string,
): Record<string, string> {
  const envVar = server.credentialEnvVar?.trim()
  const bearerToken = envVar ? process.env[envVar] : undefined
  return buildAgentixAuthHeaders({
    method,
    url,
    source: 'analytics-mcp',
    body,
    bearerToken,
  })
}

function normalizeHttpEndpoint(endpoint?: string): string {
  if (!endpoint?.trim()) {
    throw new Error('endpoint is required for http transport.')
  }

  const url = new URL(endpoint.trim())
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('HTTP MCP endpoint must use http or https.')
  }

  if (url.username || url.password) {
    throw new Error('HTTP MCP endpoint must not include inline credentials.')
  }

  return url.toString()
}

function normalizeStdioCommand(command?: string): string {
  const trimmed = command?.trim() || ''
  if (!trimmed) {
    throw new Error('command is required for stdio transport.')
  }

  if (/[\0\r\n]/.test(trimmed)) {
    throw new Error('stdio command must be a single command line.')
  }

  return trimmed
}

function endpointUrl(endpoint: string, path: string): string {
  const relativePath = path.replace(/^\//, '')
  return new URL(relativePath, endpoint.endsWith('/') ? endpoint : `${endpoint}/`).toString()
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || `mcp-${Date.now()}`
}

function registryPath(): string {
  return join(process.cwd(), '.agentix', 'mcp-servers.json')
}

function readPersistedServers(): McpServerConfig[] {
  const path = registryPath()
  if (!existsSync(path)) return []

  try {
    const data = JSON.parse(readFileSync(path, 'utf-8')) as unknown
    if (!Array.isArray(data)) return []
    return data.filter(isMcpServerConfig)
  } catch {
    return []
  }
}

function persistServers(servers: McpServerConfig[]) {
  const path = registryPath()
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(servers, null, 2), 'utf-8')
}

function mergeServers(
  defaults: McpServerConfig[],
  persisted: McpServerConfig[],
): McpServerConfig[] {
  const byId = new Map<string, McpServerConfig>()
  for (const server of defaults) byId.set(server.id, server)
  for (const server of persisted) byId.set(server.id, server)
  return Array.from(byId.values())
}

function isMcpServerConfig(value: unknown): value is McpServerConfig {
  if (!value || typeof value !== 'object') return false
  const record = value as Partial<McpServerConfig>
  return (
    typeof record.id === 'string' &&
    typeof record.name === 'string' &&
    record.enabled !== undefined &&
    (record.credentialEnvVar === undefined || typeof record.credentialEnvVar === 'string') &&
    ['http', 'stdio', 'mock'].includes(String(record.transport))
  )
}
