import { getDatabricksConnectionStatus } from '@/lib/databricks/client'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'

export async function GET(request: Request) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  return Response.json(getDatabricksConnectionStatus())
}
