'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Edge,
  type Node,
  MarkerType,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import {
  Loader2,
  RefreshCw,
  Database,
  FolderOpen,
  Table2,
  FolderArchive,
  Clock,
  GitBranch,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'
import type { ArchNode, ArchEdge, ArchNodeType } from '@/lib/studio/architecture-map'

const nodeColors: Record<ArchNodeType, { bg: string; border: string; icon: string }> = {
  catalog: { bg: '#1e3a5f', border: '#3b82f6', icon: '#60a5fa' },
  schema: { bg: '#1a3c3a', border: '#10b981', icon: '#34d399' },
  table: { bg: '#3b1f4a', border: '#a855f7', icon: '#c084fc' },
  volume: { bg: '#3b2f1f', border: '#f59e0b', icon: '#fbbf24' },
  job: { bg: '#1f2937', border: '#6b7280', icon: '#9ca3af' },
  pipeline: { bg: '#1f3b2f', border: '#059669', icon: '#10b981' },
}

const statusColors: Record<string, string> = {
  healthy: 'bg-green-500',
  warning: 'bg-yellow-500',
  error: 'bg-red-500',
  info: 'bg-blue-500',
}

const edgeColors: Record<string, string> = {
  contains: '#4b5563',
  runs_on: '#3b82f6',
  reads: '#10b981',
  writes: '#ef4444',
  transforms: '#a855f7',
}

function NodeTypeIcon({ type, className }: { type: ArchNodeType; className?: string }) {
  const Icon = type === 'catalog' ? Database : type === 'schema' ? FolderOpen : type === 'table' ? Table2 : type === 'volume' ? FolderArchive : type === 'job' ? Clock : GitBranch
  const color = nodeColors[type]?.icon || '#9ca3af'
  return <Icon className={className} style={{ color }} />
}

function buildReactFlowNodes(nodes: ArchNode[]): Node[] {
  const levelMap: Record<ArchNodeType, number> = {
    catalog: 0,
    schema: 1,
    table: 2,
    volume: 2,
    job: 3,
    pipeline: 3,
  }

  const byLevel = new Map<number, ArchNode[]>()
  for (const node of nodes) {
    const level = levelMap[node.type]
    if (!byLevel.has(level)) byLevel.set(level, [])
    byLevel.get(level)!.push(node)
  }

  return nodes.map((node, _index) => {
    const level = levelMap[node.type]
    const siblings = byLevel.get(level) || []
    const siblingIndex = siblings.indexOf(node)
    const x = siblingIndex * 260
    const y = level * 200

    return {
      id: node.id,
      type: 'default',
      position: { x, y },
      data: {
        label: (
          <div className="min-w-40">
            <div className="flex items-center gap-2">
              <NodeTypeIcon type={node.type} className="h-3.5 w-3.5" />
              <span className="text-xs font-semibold truncate">{node.label}</span>
              <div className={cn('h-2 w-2 shrink-0 rounded-full', statusColors[node.status])} />
            </div>
            {node.type !== 'catalog' && node.type !== 'schema' && (
              <div className="mt-1 truncate text-[10px] text-muted-foreground" title={node.fullName}>
                {node.fullName}
              </div>
            )}
          </div>
        ),
      },
      style: {
        background: nodeColors[node.type]?.bg || '#1f2937',
        borderColor: nodeColors[node.type]?.border || '#4b5563',
        borderWidth: 1,
        borderRadius: 8,
        fontSize: 12,
      },
    }
  })
}

function buildReactFlowEdges(edges: ArchEdge[]): Edge[] {
  return edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    label: edge.label || edge.type,
    animated: edge.type === 'runs_on',
    style: {
      stroke: edgeColors[edge.type] || '#4b5563',
      strokeWidth: 1.5,
    },
    markerEnd: {
      type: MarkerType.ArrowClosed,
      color: edgeColors[edge.type] || '#4b5563',
      width: 15,
      height: 15,
    },
  }))
}

export function ArchitectureMapGraph() {
  const [graph, setGraph] = useState<{ nodes: ArchNode[]; edges: ArchEdge[] }>({ nodes: [], edges: [] })
  const [loading, setLoading] = useState(false)
  const [selectedNode, setSelectedNode] = useState<ArchNode | null>(null)

  const loadGraph = useCallback(async () => {
    setLoading(true)
    setSelectedNode(null)
    try {
      const response = await fetch('/api/studio/architecture-map')
      const data = await response.json()
      if (data.ok) setGraph({ nodes: data.graph.nodes || [], edges: data.graph.edges || [] })
    } catch {
      // Silently fail
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadGraph()
  }, [loadGraph])

  const flowNodes = useMemo(() => buildReactFlowNodes(graph.nodes), [graph.nodes])
  const flowEdges = useMemo(() => buildReactFlowEdges(graph.edges), [graph.edges])

  const [nodes, setNodes, onNodesChange] = useNodesState(flowNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(flowEdges)

  useEffect(() => {
    setNodes(flowNodes)
    setEdges(flowEdges)
  }, [flowNodes, flowEdges, setNodes, setEdges])

  const onNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    const archNode = graph.nodes.find((n) => n.id === node.id)
    if (archNode) setSelectedNode(archNode)
  }, [graph.nodes])

  const summary = useMemo(() => {
    const byType: Record<string, number> = {}
    for (const node of graph.nodes) {
      byType[node.type] = (byType[node.type] || 0) + 1
    }
    return byType
  }, [graph.nodes])

  if (graph.nodes.length === 0 && !loading) {
    return (
      <Card className="rounded-lg">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center justify-between text-base">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-primary" />
              Architecture Map
            </div>
            <Button variant="ghost" size="sm" onClick={loadGraph} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            </Button>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="p-6 text-center text-sm text-muted-foreground">
            Click refresh to load the architecture map.
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="rounded-lg">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-primary" />
            Architecture Map
          </div>
          <div className="flex items-center gap-2">
            <div className="flex gap-3 text-xs text-muted-foreground">
              {Object.entries(summary).map(([type, count]) => (
                <span key={type} className="flex items-center gap-1">
                  <NodeTypeIcon type={type as ArchNodeType} className="h-3 w-3" />
                  {count}
                </span>
              ))}
            </div>
            <Button variant="ghost" size="sm" onClick={loadGraph} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            </Button>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="h-[600px] rounded-md border border-border bg-background/50">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onNodeClick={onNodeClick}
              fitView
              fitViewOptions={{ padding: 0.2 }}
              proOptions={{ hideAttribution: true }}
              className="bg-background"
            >
              <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="var(--border)" />
              <Controls className="!bg-card !border-border [&>button]:!bg-card [&>button]:!text-foreground" />
              <MiniMap className="!bg-card !border-border" maskColor="rgba(0, 0, 0, 0.7)" />
            </ReactFlow>
          </div>

          <ScrollArea className="h-[600px] rounded-md border border-border bg-background/50 p-4">
            {selectedNode ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <NodeTypeIcon type={selectedNode.type} className="h-5 w-5" />
                  <h3 className="font-semibold">{selectedNode.label}</h3>
                  <div className={cn('h-2.5 w-2.5 rounded-full', statusColors[selectedNode.status])} />
                </div>

                <div className="space-y-2 text-xs text-muted-foreground">
                  <div>
                    <span className="font-medium text-foreground">Type:</span> {selectedNode.type}
                  </div>
                  <div>
                    <span className="font-medium text-foreground">Full Name:</span>{' '}
                    <span className="font-mono">{selectedNode.fullName}</span>
                  </div>
                  {selectedNode.parentId && (
                    <div>
                      <span className="font-medium text-foreground">Parent:</span>{' '}
                      <span className="font-mono">{selectedNode.parentId}</span>
                    </div>
                  )}
                </div>

                <Separator />

                <div className="space-y-2">
                  <h4 className="text-xs font-medium">Metadata</h4>
                  <ScrollArea className="max-h-64 rounded-md border border-border/50 bg-[#0a0a0a] p-2">
                    <pre className="text-[10px] text-muted-foreground font-mono whitespace-pre-wrap">
                      {JSON.stringify(selectedNode.metadata, null, 2)}
                    </pre>
                  </ScrollArea>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-medium">Connections</h4>
                  <div className="space-y-1">
                    {graph.edges
                      .filter((e) => e.source === selectedNode.id || e.target === selectedNode.id)
                      .slice(0, 10)
                      .map((edge) => {
                        const isSource = edge.source === selectedNode.id
                        const otherId = isSource ? edge.target : edge.source
                        const otherNode = graph.nodes.find((n) => n.id === otherId)
                        return (
                          <div key={edge.id} className="flex items-center gap-2 text-xs">
                            <NodeTypeIcon type={otherNode?.type || 'table'} className="h-3 w-3" />
                            <span className="truncate">{otherNode?.label || otherId}</span>
                            <Badge variant="outline" className="text-[10px] ml-auto">
                              {edge.type}
                            </Badge>
                          </div>
                        )
                      })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-32 text-center">
                <Database className="h-8 w-8 text-muted-foreground/50" />
                <p className="mt-2 text-sm text-muted-foreground">Click a node to view details</p>
              </div>
            )}
          </ScrollArea>
        </div>
      </CardContent>
    </Card>
  )
}

function Separator() {
  return <div className="h-px bg-border my-3" />
}
