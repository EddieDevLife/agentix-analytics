import { NextResponse } from 'next/server'
import { generateArchitectureGraph } from '@/lib/studio/architecture-map'
import { recordPulseEvent } from '@/lib/pulse/events'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'

export async function GET(request: Request) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  const graph = await generateArchitectureGraph()

  recordPulseEvent({
    type: 'databricks_tool_call',
    source: 'analytics-architecture-map',
    payload: {
      action: 'generate_architecture_graph',
      totalNodes: graph.summary.totalNodes,
      totalEdges: graph.summary.totalEdges,
      byType: graph.summary.byType,
    },
    metadata: {
      tool_name: 'architecture_map',
      execution_mode: 'executed',
      success: true,
    },
  })

  return NextResponse.json({ ok: true, graph })
}

export async function POST(request: Request) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  const graph = await generateArchitectureGraph()

  recordPulseEvent({
    type: 'databricks_tool_call',
    source: 'analytics-architecture-map',
    payload: {
      action: 'generate_architecture_graph_manual',
      totalNodes: graph.summary.totalNodes,
      totalEdges: graph.summary.totalEdges,
      byType: graph.summary.byType,
    },
    metadata: {
      tool_name: 'architecture_map',
      execution_mode: 'executed',
      success: true,
    },
  })

  return NextResponse.json({ ok: true, graph }, { status: 201 })
}
