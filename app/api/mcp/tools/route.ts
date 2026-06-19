import { NextRequest } from 'next/server'
import { listMcpTools, listMcpToolsByServer } from '@/lib/mcp/registry'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'

export async function GET(req: NextRequest) {
  const authError = await requireAgentixAuth(req)
  if (authError) return authError

  const serverId = req.nextUrl.searchParams.get('serverId')
  const grouped = req.nextUrl.searchParams.get('grouped') === 'true'

  if (serverId) {
    const tools = await listMcpTools(serverId)
    return Response.json({ tools, serverId })
  }

  if (grouped) {
    const byServer = await listMcpToolsByServer()
    return Response.json({ servers: byServer })
  }

  // Flat list from all servers
  const allTools = await listMcpTools()
  return Response.json({ tools: allTools })
}
