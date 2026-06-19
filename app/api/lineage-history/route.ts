import { NextRequest } from 'next/server'
import { buildAgentixAuthHeaders, requireAgentixAuth } from '@/lib/security/agentix-auth'

/**
 * Endpoint para buscar histórico de linhagens salvas.
 * GET /api/lineage-history?runId=xxx&limit=50
 */
export async function GET(req: NextRequest) {
  const authError = await requireAgentixAuth(req)
  if (authError) return authError

  const { searchParams } = new URL(req.url)
  const runId = searchParams.get('runId')
  const limit = parseInt(searchParams.get('limit') || '50')

  // Prefer proxying to Hive (source of truth for lineage persistence)
  const hiveBaseUrl = process.env.HIVE_BASE_URL?.trim().replace(/\/+$/, '')
  const explicit = process.env.HIVE_LINEAGE_HISTORY_URL?.trim()
  const upstream = explicit || (hiveBaseUrl ? `${hiveBaseUrl}/api/lineage-history` : null)

  if (!upstream) {
    return Response.json(
      {
        success: false,
        error: 'not_configured',
        message: 'Configure HIVE_BASE_URL or HIVE_LINEAGE_HISTORY_URL to enable lineage history.',
        records: [],
        filters: { runId, limit },
      },
      { status: 501 },
    )
  }

  const upstreamUrl = new URL(upstream)
  upstreamUrl.searchParams.set('limit', String(limit))
  if (runId) upstreamUrl.searchParams.set('run_id', runId)

  try {
    const headers = buildAgentixAuthHeaders({
      method: 'GET',
      url: upstreamUrl.toString(),
      source: 'analytics',
      headers: { accept: 'application/json' },
    })

    const res = await fetch(upstreamUrl.toString(), { headers })
    const data = await res.json().catch(() => ({}))
    return Response.json(data, { status: res.status })
  } catch {
    return Response.json(
      {
        success: false,
        error: 'upstream_unavailable',
        message: 'Failed to reach Hive lineage history endpoint.',
        records: [],
        filters: { runId, limit },
      },
      { status: 502 },
    )
  }
}
