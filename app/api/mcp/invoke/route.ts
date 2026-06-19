import { invokeMcpTool } from '@/lib/mcp/registry'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'

export async function POST(req: Request) {
  const authError = await requireAgentixAuth(req)
  if (authError) return authError

  const body = await req.json().catch(() => null) as {
    serverId?: string
    toolId?: string
    input?: Record<string, unknown>
    confirmed?: boolean
  } | null

  if (!body?.serverId || !body.toolId) {
    return Response.json(
      { ok: false, error: 'serverId and toolId are required' },
      { status: 400 },
    )
  }

  const result = await invokeMcpTool({
    serverId: body.serverId,
    toolId: body.toolId,
    input: body.input || {},
    confirmed: body.confirmed,
  })

  return Response.json(result, { status: result.ok ? 200 : 502 })
}
