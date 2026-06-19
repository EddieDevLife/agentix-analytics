'use client'

import { memo } from 'react'
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type Edge,
  type EdgeProps,
} from '@xyflow/react'
import { ArrowRight, Combine, BarChart2, Link2, Filter } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { LineageEdgeData } from '@/lib/lineage/types'

const typeIcons = {
  direct: ArrowRight,
  transform: Combine,
  aggregate: BarChart2,
  join: Link2,
  filter: Filter,
}

const typeColors = {
  direct: 'var(--edge-direct)',
  transform: 'var(--edge-transform)',
  aggregate: 'var(--edge-aggregate)',
  join: 'var(--edge-join)',
  filter: 'var(--muted-foreground)',
}

const typeBgColors = {
  direct: 'bg-muted',
  transform: 'bg-[var(--edge-transform)]/20',
  aggregate: 'bg-[var(--edge-aggregate)]/20',
  join: 'bg-[var(--edge-join)]/20',
  filter: 'bg-muted',
}

function DataEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps<Edge<LineageEdgeData>>) {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    curvature: 0.25,
  })

  const relationship = data?.relationship
  const type = relationship?.type || 'direct'
  const Icon = typeIcons[type]
  const color = typeColors[type]
  const isHighlighted = data?.isHighlighted || selected

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: color,
          strokeWidth: isHighlighted ? 3 : 2,
          opacity: isHighlighted ? 1 : 0.6,
          transition: 'all 0.2s ease',
        }}
        markerEnd={`url(#arrow-${type})`}
      />
      
      {relationship && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            className={cn(
              'flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium border border-border/50 shadow-sm transition-all',
              typeBgColors[type],
              isHighlighted && 'scale-110 shadow-md'
            )}
          >
            <Icon className="h-3 w-3" style={{ color }} />
            <span className="text-foreground/80">
              {relationship.from.column}
            </span>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  )
}

export const DataEdge = memo(DataEdgeComponent)

// SVG markers for edge arrows
export function EdgeMarkers() {
  return (
    <svg style={{ position: 'absolute', width: 0, height: 0 }}>
      <defs>
        {Object.entries(typeColors).map(([type, color]) => (
          <marker
            key={type}
            id={`arrow-${type}`}
            viewBox="0 0 20 20"
            refX="15"
            refY="10"
            markerWidth="8"
            markerHeight="8"
            orient="auto-start-reverse"
          >
            <path
              d="M 0 0 L 20 10 L 0 20 z"
              fill={color}
            />
          </marker>
        ))}
      </defs>
    </svg>
  )
}
