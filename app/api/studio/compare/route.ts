import { LineageSchema } from '@/lib/lineage/types'
import { compareWithBaseline } from '@/lib/studio/lineage-store'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'

export async function POST(req: Request) {
  const authError = await requireAgentixAuth(req)
  if (authError) return authError

  const body = await req.json().catch(() => null) as {
    productSlug?: string
    lineage?: unknown
  } | null

  if (!body?.lineage) {
    return Response.json({ error: 'lineage is required' }, { status: 400 })
  }

  const lineage = LineageSchema.safeParse(body.lineage)
  if (!lineage.success) {
    return Response.json({ error: 'invalid lineage payload' }, { status: 400 })
  }

  return Response.json({
    comparison: compareWithBaseline(body.productSlug, lineage.data),
  })
}
