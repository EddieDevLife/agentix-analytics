import { NextRequest } from 'next/server'
import { LineageSchema } from '@/lib/lineage/types'
import { readHistoryRecords, saveStudioHistoryRecord } from '@/lib/studio/lineage-store'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'

export async function GET(req: NextRequest) {
  const authError = await requireAgentixAuth(req)
  if (authError) return authError

  const productSlug = req.nextUrl.searchParams.get('productSlug') || undefined
  const limit = Number(req.nextUrl.searchParams.get('limit') || '50')
  return Response.json({ records: readHistoryRecords(productSlug, limit) })
}

export async function POST(req: Request) {
  const authError = await requireAgentixAuth(req)
  if (authError) return authError

  const body = await req.json().catch(() => null) as {
    productSlug?: string
    runId?: string
    parserUsed?: 'ai' | 'local'
    sql?: string
    lineage?: unknown
  } | null

  if (!body?.sql || !body.lineage) {
    return Response.json({ error: 'sql and lineage are required' }, { status: 400 })
  }

  const lineage = LineageSchema.safeParse(body.lineage)
  if (!lineage.success) {
    return Response.json({ error: 'invalid lineage payload' }, { status: 400 })
  }

  const record = saveStudioHistoryRecord({
    productSlug: body.productSlug,
    runId: body.runId,
    parserUsed: body.parserUsed,
    sql: body.sql,
    lineage: lineage.data,
  })

  return Response.json({ record }, { status: 201 })
}
