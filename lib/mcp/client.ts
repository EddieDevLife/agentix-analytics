import { ChildProcess, spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import type { McpServerConfig, McpToolDefinition } from '@/lib/agentix/types'

export type McpServerState = 'stopped' | 'starting' | 'running' | 'error'

export type McpServerSession = {
  server: McpServerConfig
  process: ChildProcess | null
  state: McpServerState
  capabilities: Record<string, unknown> | null
  serverInfo: { name: string; version: string } | null
  tools: McpToolDefinition[]
  resources: McpResourceDefinition[]
  prompts: McpPromptDefinition[]
  lastError: string | null
  startedAt: number | null
  requestId: number
}

export type McpResourceDefinition = {
  id: string
  name: string
  description?: string
  uri?: string
  mimeType?: string
  serverId: string
}

export type McpPromptDefinition = {
  id: string
  name: string
  description?: string
  arguments?: Array<{ name: string; description?: string; required?: boolean }>
  serverId: string
}

export type McpToolCallResult = {
  ok: boolean
  tool: McpToolDefinition
  output?: Record<string, unknown> | string
  error?: string
  transport: 'stdio' | 'http' | 'mock'
}

const activeSessions = new Map<string, McpServerSession>()

const MCP_PROTOCOL_VERSION = '2024-11-05'

export function createSession(config: McpServerConfig): McpServerSession {
  const session: McpServerSession = {
    server: config,
    process: null,
    state: 'stopped',
    capabilities: null,
    serverInfo: null,
    tools: [],
    resources: [],
    prompts: [],
    lastError: null,
    startedAt: null,
    requestId: 1,
  }
  activeSessions.set(config.id, session)
  return session
}

export function getSession(serverId: string): McpServerSession | null {
  return activeSessions.get(serverId) || null
}

export function listSessions(): McpServerSession[] {
  return Array.from(activeSessions.values())
}

export async function startStdioServer(config: McpServerConfig): Promise<McpServerSession> {
  let session = getSession(config.id)
  if (session && session.state !== 'stopped') {
    return session
  }

  if (!session) {
    session = createSession(config)
  }

  if (!config.command) {
    session.state = 'error'
    session.lastError = 'stdio server requires a command.'
    return session
  }

  session.state = 'starting'
  session.lastError = null

  const [command, ...args] = config.command.split(/\s+/)

  try {
    const child = spawn(command, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: {
        ...process.env,
        ...(config.credentialEnvVar && process.env[config.credentialEnvVar]
          ? { [config.credentialEnvVar]: process.env[config.credentialEnvVar] }
          : {}),
      },
    })

    session.process = child
    const stdout = createInterface(child.stdout!)

    const responseWaiters = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>()

    stdout.on('line', (line) => {
      const trimmed = line.trim()
      if (!trimmed) return

      try {
        const message = JSON.parse(trimmed)

        if (message.id && responseWaiters.has(message.id)) {
          const waiter = responseWaiters.get(message.id)!
          responseWaiters.delete(message.id)
          if (message.error) {
            waiter.reject(new Error(message.error.message || String(message.error)))
          } else {
            waiter.resolve(message.result)
          }
        }
      } catch {
        // Ignore non-JSON lines (could be logging from the server)
      }
    })

    child.stderr?.on('data', (data) => {
      const text = String(data).trim()
      if (text) {
        // Log stderr for debugging
        console.error(`[MCP stdio ${config.id}] stderr:`, text)
      }
    })

    child.on('exit', (code) => {
      session.state = 'stopped'
      console.log(`[MCP stdio ${config.id}] Process exited with code ${code}`)
      // Reject all pending requests
      for (const [id, waiter] of responseWaiters) {
        responseWaiters.delete(id)
        waiter.reject(new Error(`Server process exited with code ${code}`))
      }
    })

    child.on('error', (error) => {
      session.state = 'error'
      session.lastError = error.message
      console.error(`[MCP stdio ${config.id}] Process error:`, error.message)
      for (const [id, waiter] of responseWaiters) {
        responseWaiters.delete(id)
        waiter.reject(error)
      }
    })

    const sendRequest = async (method: string, params: Record<string, unknown> = {}): Promise<unknown> => {
      const id = session!.requestId++
      const message = {
        jsonrpc: '2.0',
        id,
        method,
        params,
      }

      const promise = new Promise<unknown>((resolve, reject) => {
        responseWaiters.set(id, { resolve, reject })
        // Timeout after 30 seconds
        setTimeout(() => {
          if (responseWaiters.has(id)) {
            responseWaiters.delete(id)
            reject(new Error(`Request ${method} timed out after 30s`))
          }
        }, 30000)
      })

      child.stdin!.write(`${JSON.stringify(message)}\n`)
      return promise
    }

    const sendNotification = (method: string, params: Record<string, unknown> = {}) => {
      const message = {
        jsonrpc: '2.0',
        method,
        params,
      }
      child.stdin!.write(`${JSON.stringify(message)}\n`)
    }

    // MCP Protocol Handshake
    // Step 1: Initialize
    const initResult = await sendRequest('initialize', {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {
        tools: {},
        resources: {},
        prompts: {},
      },
      clientInfo: {
        name: 'agentix-analytics',
        version: '0.1.0',
      },
    }) as { protocolVersion?: string; capabilities?: Record<string, unknown>; serverInfo?: { name: string; version: string } }

    session.capabilities = initResult.capabilities || {}
    session.serverInfo = initResult.serverInfo || { name: config.name, version: 'unknown' }

    // Step 2: Send initialized notification
    sendNotification('notifications/initialized')

    session.state = 'running'
    session.startedAt = Date.now()

    // Step 3: Discover tools, resources, prompts
    await discoverCapabilities(session, sendRequest)

    return session
  } catch (error) {
    session.state = 'error'
    session.lastError = error instanceof Error ? error.message : 'Unknown error'
    if (session.process) {
      session.process.kill('SIGTERM')
      session.process = null
    }
    return session
  }
}

async function discoverCapabilities(
  session: McpServerSession,
  sendRequest: (method: string, params?: Record<string, unknown>) => Promise<unknown>,
) {
  // Discover tools
  if (session.capabilities && (session.capabilities as Record<string, unknown>).tools) {
    try {
      const toolsResult = await sendRequest('tools/list') as { tools?: Array<{ name: string; description?: string; inputSchema?: Record<string, unknown> }> }
      if (Array.isArray(toolsResult?.tools)) {
        session.tools = toolsResult.tools.map((tool) => ({
          id: `mcp:${session.server.id}:${tool.name}`,
          name: tool.name,
          description: tool.description || 'MCP tool',
          kind: 'mcp' as const,
          serverId: session.server.id,
          inputSchema: tool.inputSchema,
        }))
      }
    } catch (error) {
      console.error(`[MCP ${session.server.id}] Failed to list tools:`, error)
    }
  }

  // Discover resources
  if (session.capabilities && (session.capabilities as Record<string, unknown>).resources) {
    try {
      const resourcesResult = await sendRequest('resources/list') as { resources?: Array<{ name: string; description?: string; uri?: string; mimeType?: string }> }
      if (Array.isArray(resourcesResult?.resources)) {
        session.resources = resourcesResult.resources.map((resource) => ({
          id: `mcp-resource:${session.server.id}:${resource.name}`,
          name: resource.name,
          description: resource.description,
          uri: resource.uri,
          mimeType: resource.mimeType,
          serverId: session.server.id,
        }))
      }
    } catch (error) {
      console.error(`[MCP ${session.server.id}] Failed to list resources:`, error)
    }
  }

  // Discover prompts
  if (session.capabilities && (session.capabilities as Record<string, unknown>).prompts) {
    try {
      const promptsResult = await sendRequest('prompts/list') as { prompts?: Array<{ name: string; description?: string; arguments?: Array<{ name: string; description?: string; required?: boolean }> }> }
      if (Array.isArray(promptsResult?.prompts)) {
        session.prompts = promptsResult.prompts.map((prompt) => ({
          id: `mcp-prompt:${session.server.id}:${prompt.name}`,
          name: prompt.name,
          description: prompt.description,
          arguments: prompt.arguments,
          serverId: session.server.id,
        }))
      }
    } catch (error) {
      console.error(`[MCP ${session.server.id}] Failed to list prompts:`, error)
    }
  }
}

export async function stopStdioServer(serverId: string): Promise<void> {
  const session = getSession(serverId)
  if (!session || session.state === 'stopped') return

  if (session.process) {
    // Send graceful shutdown notification
    try {
      const sendRequest = (method: string, params: Record<string, unknown> = {}) => {
        const id = session!.requestId++
        const message = { jsonrpc: '2.0', id, method, params }
        session!.process!.stdin!.write(`${JSON.stringify(message)}\n`)
      }
      sendRequest('shutdown')
    } catch {
      // Ignore errors during shutdown
    }

    session.process.kill('SIGTERM')

    // Force kill after 5 seconds if still running
    setTimeout(() => {
      if (session.process && !session.process.killed) {
        session.process.kill('SIGKILL')
      }
    }, 5000)
  }

  session.state = 'stopped'
  session.process = null
  session.capabilities = null
  session.serverInfo = null
  session.tools = []
  session.resources = []
  session.prompts = []
}

export async function callStdioTool(
  serverId: string,
  toolName: string,
  input: Record<string, unknown>,
): Promise<McpToolCallResult> {
  const session = getSession(serverId)
  if (!session || session.state !== 'running') {
    return {
      ok: false,
      tool: { id: `mcp:${serverId}:${toolName}`, name: toolName, description: '', kind: 'mcp', serverId },
      error: `Server ${serverId} is not running (state: ${session?.state || 'not found'}).`,
      transport: 'stdio',
    }
  }

  const tool = session.tools.find((t) => t.name === toolName)
  if (!tool) {
    return {
      ok: false,
      tool: { id: `mcp:${serverId}:${toolName}`, name: toolName, description: '', kind: 'mcp', serverId },
      error: `Tool ${toolName} not found on server ${serverId}.`,
      transport: 'stdio',
    }
  }

  if (!session.process) {
    return {
      ok: false,
      tool,
      error: 'Server process not available.',
      transport: 'stdio',
    }
  }

  const id = session.requestId++
  const message = {
    jsonrpc: '2.0',
    id,
    method: 'tools/call',
    params: {
      name: toolName,
      arguments: input,
    },
  }

  return new Promise<McpToolCallResult>((resolve) => {
    const timeout = setTimeout(() => {
      resolve({
        ok: false,
        tool,
        error: 'Tool call timed out after 60s.',
        transport: 'stdio',
      })
    }, 60000)

    const stdout = createInterface(session.process!.stdout!)
    const onLine = (line: string) => {
      const trimmed = line.trim()
      if (!trimmed) return

      try {
        const response = JSON.parse(trimmed)
        if (response.id === id) {
          clearTimeout(timeout)
          stdout.removeListener('line', onLine)

          if (response.error) {
            resolve({
              ok: false,
              tool,
              error: String(response.error.message || response.error),
              transport: 'stdio',
            })
          } else {
            resolve({
              ok: true,
              tool,
              output: response.result,
              transport: 'stdio',
            })
          }
        }
      } catch {
        // Ignore non-JSON or non-matching lines
      }
    }
    stdout.on('line', onLine)

    session.process!.stdin!.write(`${JSON.stringify(message)}\n`)
  })
}

export async function readStdioResource(serverId: string, uri: string): Promise<{
  ok: boolean
  content?: string | Buffer
  mimeType?: string
  error?: string
}> {
  const session = getSession(serverId)
  if (!session || session.state !== 'running') {
    return { ok: false, error: `Server ${serverId} is not running.` }
  }

  if (!session.process) {
    return { ok: false, error: 'Server process not available.' }
  }

  const id = session.requestId++
  const message = {
    jsonrpc: '2.0',
    id,
    method: 'resources/read',
    params: { uri },
  }

  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      resolve({ ok: false, error: 'Resource read timed out after 60s.' })
    }, 60000)

    const stdout = createInterface(session.process!.stdout!)
    const onLine = (line: string) => {
      const trimmed = line.trim()
      if (!trimmed) return

      try {
        const response = JSON.parse(trimmed)
        if (response.id === id) {
          clearTimeout(timeout)
          stdout.removeListener('line', onLine)

          if (response.error) {
            resolve({ ok: false, error: String(response.error.message || response.error) })
          } else {
            const result = response.result
            resolve({
              ok: true,
              content: result?.contents?.text || result?.contents,
              mimeType: result?.mimeType,
            })
          }
        }
      } catch {
        // Ignore
      }
    }
    stdout.on('line', onLine)

    session.process!.stdin!.write(`${JSON.stringify(message)}\n`)
  })
}

export function getServerHealth(serverId: string): {
  state: McpServerState
  toolsCount: number
  resourcesCount: number
  promptsCount: number
  lastError: string | null
  uptime: number | null
} {
  const session = getSession(serverId)
  if (!session) {
    return { state: 'stopped', toolsCount: 0, resourcesCount: 0, promptsCount: 0, lastError: null, uptime: null }
  }

  return {
    state: session.state,
    toolsCount: session.tools.length,
    resourcesCount: session.resources.length,
    promptsCount: session.prompts.length,
    lastError: session.lastError,
    uptime: session.startedAt ? Date.now() - session.startedAt : null,
  }
}
