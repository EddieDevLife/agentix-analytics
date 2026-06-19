'use client'

import { useCallback, useMemo } from 'react'
import {
  ReactFlow,
  Controls,
  MiniMap,
  Background,
  BackgroundVariant,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type OnSelectionChangeParams,
  Panel,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'

import { TableNode } from './table-node'
import { DataEdge, EdgeMarkers } from './data-edge'
import type { Lineage, Table, TableNodeData, LineageEdgeData } from '@/lib/lineage/types'
import { cn } from '@/lib/utils'

const nodeTypes = {
  table: TableNode,
}

const edgeTypes = {
  lineage: DataEdge,
}

function convertToNodes(lineage: Lineage): Node<TableNodeData>[] {
  const nodes: Node<TableNodeData>[] = []
  const tablesByType: Record<string, Table[]> = {
    source: [],
    cte: [],
    subquery: [],
    target: [],
  }

  // Group tables by type
  lineage.tables.forEach((table) => {
    tablesByType[table.type].push(table)
  })

  // Position nodes in columns by type
  const columnX: Record<string, number> = {
    source: 0,
    cte: 350,
    subquery: 350,
    target: 700,
  }

  let sourceY = 0
  let intermediateY = 0
  let targetY = 0

  lineage.tables.forEach((table) => {
    const x = columnX[table.type]
    let y: number

    if (table.type === 'source') {
      y = sourceY
      sourceY += 250
    } else if (table.type === 'cte' || table.type === 'subquery') {
      y = intermediateY
      intermediateY += 250
    } else {
      y = targetY
      targetY += 250
    }

    // Center the columns that have fewer nodes
    const maxNodes = Math.max(
      tablesByType.source.length,
      tablesByType.cte.length + tablesByType.subquery.length,
      tablesByType.target.length
    )

    if (table.type === 'source' && tablesByType.source.length < maxNodes) {
      const offset = ((maxNodes - tablesByType.source.length) * 250) / 2
      y = sourceY - 250 + offset
    }

    nodes.push({
      id: table.id,
      type: 'table',
      position: { x, y },
      data: {
        table,
        isSelected: false,
        isHighlighted: false,
      },
    })
  })

  return nodes
}

function convertToEdges(lineage: Lineage): Edge<LineageEdgeData>[] {
  const tableIdByName = new Map<string, string>()
  lineage.tables.forEach((table) => {
    tableIdByName.set(table.id, table.id)
    tableIdByName.set(table.name, table.id)
    if (table.schema) tableIdByName.set(`${table.schema}.${table.name}`, table.id)
  })

  return lineage.relationships.map((rel) => ({
    id: rel.id,
    source: tableIdByName.get(rel.from.table) || rel.from.table,
    target: tableIdByName.get(rel.to.table) || rel.to.table,
    type: 'lineage',
    animated: rel.type === 'transform' || rel.type === 'aggregate',
    data: {
      relationship: rel,
      isHighlighted: false,
    },
  }))
}

type LineageGraphProps = {
  lineage: Lineage | null
  onTableSelect?: (table: Table | null) => void
  className?: string
}

export function LineageGraph({ lineage, onTableSelect, className }: LineageGraphProps) {
  const initialNodes = useMemo(
    () => (lineage ? convertToNodes(lineage) : []),
    [lineage]
  )

  const initialEdges = useMemo(
    () => (lineage ? convertToEdges(lineage) : []),
    [lineage]
  )

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges)

  // Update nodes when lineage changes
  useMemo(() => {
    if (lineage) {
      setNodes(convertToNodes(lineage))
      setEdges(convertToEdges(lineage))
    }
  }, [lineage, setNodes, setEdges])

  const onSelectionChange = useCallback(
    ({ nodes: selectedNodes }: OnSelectionChangeParams) => {
      const selectedNode = selectedNodes[0]
      
      if (selectedNode) {
        const nodeData = selectedNode.data as TableNodeData
        onTableSelect?.(nodeData.table)

        // Highlight connected edges
        setEdges((eds) =>
          eds.map((edge) => ({
            ...edge,
            data: {
              ...edge.data,
              isHighlighted: edge.source === selectedNode.id || edge.target === selectedNode.id,
            } as LineageEdgeData,
          }))
        )

        // Highlight the selected node
        setNodes((nds) =>
          nds.map((node) => ({
            ...node,
            data: {
              ...node.data,
              isSelected: node.id === selectedNode.id,
              isHighlighted: false,
            } as TableNodeData,
          }))
        )
      } else {
        onTableSelect?.(null)

        // Reset all highlights
        setEdges((eds) =>
          eds.map((edge) => ({
            ...edge,
            data: {
              ...edge.data,
              isHighlighted: false,
            } as LineageEdgeData,
          }))
        )

        setNodes((nds) =>
          nds.map((node) => ({
            ...node,
            data: {
              ...node.data,
              isSelected: false,
              isHighlighted: false,
            } as TableNodeData,
          }))
        )
      }
    },
    [onTableSelect, setEdges, setNodes]
  )

  if (!lineage) {
    return (
      <div className={cn('flex items-center justify-center h-full bg-card rounded-lg border border-border', className)}>
        <div className="text-center text-muted-foreground">
          <p className="text-lg font-medium">Nenhuma linhagem para exibir</p>
          <p className="text-sm mt-1">Cole uma query SQL e clique em Analisar</p>
        </div>
      </div>
    )
  }

  return (
    <div className={cn('h-full w-full', className)}>
      <EdgeMarkers />
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onSelectionChange={onSelectionChange}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.1}
        maxZoom={2}
        defaultEdgeOptions={{
          type: 'lineage',
        }}
        proOptions={{ hideAttribution: true }}
        className="bg-background"
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="var(--border)" />
        <Controls 
          className="!bg-card !border-border !shadow-lg [&>button]:!bg-card [&>button]:!border-border [&>button]:!text-foreground [&>button:hover]:!bg-muted"
        />
        <MiniMap
          className="!bg-card !border-border"
          nodeColor={(node) => {
            const data = node.data as TableNodeData
            const colors = {
              source: 'var(--node-source)',
              target: 'var(--node-target)',
              cte: 'var(--node-cte)',
              subquery: 'var(--node-subquery)',
            }
            return colors[data.table.type] || 'var(--muted)'
          }}
          maskColor="rgba(0, 0, 0, 0.7)"
        />
        <Panel position="top-left" className="bg-card/80 backdrop-blur-sm rounded-lg border border-border p-3 shadow-lg">
          <div className="flex flex-wrap gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full bg-[var(--node-source)]" />
              <span className="text-muted-foreground">Source</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full bg-[var(--node-cte)]" />
              <span className="text-muted-foreground">CTE</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full bg-[var(--node-subquery)]" />
              <span className="text-muted-foreground">Subquery</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full bg-[var(--node-target)]" />
              <span className="text-muted-foreground">Target</span>
            </div>
          </div>
        </Panel>
      </ReactFlow>
    </div>
  )
}
