import { NextRequest } from 'next/server'
import { LineageSchema } from '@/lib/lineage/types'
import { readBaseline, saveBaseline } from '@/lib/studio/lineage-store'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'

export async function GET(req: NextRequest) {
  const authError = await requireAgentixAuth(req)
  if (authError) return authError

  const productSlug = req.nextUrl.searchParams.get('productSlug') || undefined
  return Response.json({ baseline: readBaseline(productSlug) })
}

export async function POST(req: Request) {
  const authError = await requireAgentixAuth(req)
  if (authError) return authError

  const body = await req.json().catch(() => null) as {
    productSlug?: string
    sql?: string
    lineage?: unknown
  } | null

  if (!body?.lineage) {
    return Response.json({ error: 'lineage is required' }, { status: 400 })
  }

  const lineage = LineageSchema.safeParse(body.lineage)
  if (!lineage.success) {
    return Response.json({ error: 'invalid lineage payload' }, { status: 400 })
  }

  const baseline = saveBaseline({
    productSlug: body.productSlug,
    sql: body.sql,
    lineage: lineage.data,
  })

  return Response.json({ baseline }, { status: 201 })
}
