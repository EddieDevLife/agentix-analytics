import type { McpServerConfig } from '@/lib/agentix/types'
import { NextRequest, NextResponse } from 'next/server'
import {
  listMcpServers,
  upsertMcpServer,
  startMcpServer,
  stopMcpServer,
  getMcpServerHealth,
  listAllMcpSessions,
} from '@/lib/mcp/registry'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'

export async function GET(request: NextRequest) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  const action = request.nextUrl.searchParams.get('action')

  // List all servers
  if (!action || action === 'list') {
    return NextResponse.json({ ok: true, servers: listMcpServers() })
  }

  // List all sessions
  if (action === 'sessions') {
    return NextResponse.json({ ok: true, sessions: listAllMcpSessions() })
  }

  // Get server health
  if (action === 'health') {
    const serverId = request.nextUrl.searchParams.get('serverId')
    if (!serverId) {
      return NextResponse.json({ ok: false, error: 'serverId is required.' }, { status: 400 })
    }
    return NextResponse.json({ ok: true, health: getMcpServerHealth(serverId) })
  }

  return NextResponse.json({ ok: false, error: 'Invalid action.' }, { status: 400 })
}

export async function POST(req: Request) {
  const authError = await requireAgentixAuth(req)
  if (authError) return authError

  const body = await req.json().catch(() => null) as Partial<McpServerConfig> & { action?: string; serverId?: string } | null

  if (!body) {
    return NextResponse.json({ error: 'invalid request body' }, { status: 400 })
  }

  const action = body.action || 'upsert'

  // Upsert server (backward compatible)
  if (action === 'upsert' || (!action && body.name)) {
    if (!body.name || !body.transport) {
      return NextResponse.json(
        { error: 'name and transport are required' },
        { status: 400 },
      )
    }

    if (!['http', 'stdio', 'mock'].includes(body.transport)) {
      return NextResponse.json({ error: 'invalid transport' }, { status: 400 })
    }

    if (body.transport === 'http' && !body.endpoint) {
      return NextResponse.json({ error: 'endpoint is required for http transport' }, { status: 400 })
    }

    if (body.transport === 'stdio' && !body.command) {
      return NextResponse.json({ error: 'command is required for stdio transport' }, { status: 400 })
    }

    let server: McpServerConfig
    try {
      server = upsertMcpServer({
        id: body.id || '',
        name: body.name,
        transport: body.transport as 'http' | 'stdio' | 'mock',
        endpoint: body.endpoint,
        command: body.command,
        credentialEnvVar: body.credentialEnvVar,
        enabled: body.enabled ?? true,
      })
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : 'invalid server config' },
        { status: 400 },
      )
    }

    return NextResponse.json({ ok: true, server }, { status: 201 })
  }

  // Start stdio server
  if (action === 'start') {
    if (!body.serverId) {
      return NextResponse.json({ ok: false, error: 'serverId is required.' }, { status: 400 })
    }
    const result = await startMcpServer(body.serverId)
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 500 })
    }
    return NextResponse.json({ ok: true, state: result.state, tools: result.tools })
  }

  // Stop stdio server
  if (action === 'stop') {
    if (!body.serverId) {
      return NextResponse.json({ ok: false, error: 'serverId is required.' }, { status: 400 })
    }
    const result = await stopMcpServer(body.serverId)
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 500 })
    }
    return NextResponse.json({ ok: true, state: result.state })
  }

  return NextResponse.json({ ok: false, error: 'Invalid action.' }, { status: 400 })
}
