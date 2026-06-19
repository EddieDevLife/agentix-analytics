'use client'

import { memo } from 'react'
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import { Table2, Database, Layers, GitBranch } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { TableNodeData } from '@/lib/lineage/types'

const typeIcons = {
  source: Database,
  target: Table2,
  cte: Layers,
  subquery: GitBranch,
}

const typeColors = {
  source: 'border-[var(--node-source)] bg-[var(--node-source)]/10',
  target: 'border-[var(--node-target)] bg-[var(--node-target)]/10',
  cte: 'border-[var(--node-cte)] bg-[var(--node-cte)]/10',
  subquery: 'border-[var(--node-subquery)] bg-[var(--node-subquery)]/10',
}

const typeIconColors = {
  source: 'text-[var(--node-source)]',
  target: 'text-[var(--node-target)]',
  cte: 'text-[var(--node-cte)]',
  subquery: 'text-[var(--node-subquery)]',
}

const typeBadgeColors = {
  source: 'bg-[var(--node-source)]/20 text-[var(--node-source)]',
  target: 'bg-[var(--node-target)]/20 text-[var(--node-target)]',
  cte: 'bg-[var(--node-cte)]/20 text-[var(--node-cte)]',
  subquery: 'bg-[var(--node-subquery)]/20 text-[var(--node-subquery)]',
}

function TableNodeComponent({ data }: NodeProps<Node<TableNodeData>>) {
  const { table, isSelected, isHighlighted } = data
  const Icon = typeIcons[table.type]

  return (
    <div
      className={cn(
        'min-w-[200px] rounded-lg border-2 bg-card shadow-lg transition-all duration-200',
        typeColors[table.type],
        isSelected && 'ring-2 ring-primary ring-offset-2 ring-offset-background',
        isHighlighted && 'shadow-xl scale-105'
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!w-3 !h-3 !bg-muted-foreground !border-2 !border-background"
      />
      
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border/50">
        <Icon className={cn('h-4 w-4', typeIconColors[table.type])} />
        <span className="font-medium text-sm text-foreground truncate flex-1">
          {table.schema ? `${table.schema}.${table.name}` : table.name}
        </span>
        <span className={cn('text-xs px-1.5 py-0.5 rounded font-medium', typeBadgeColors[table.type])}>
          {table.type.toUpperCase()}
        </span>
      </div>

      {/* Columns */}
      <div className="px-3 py-2 space-y-1 max-h-[200px] overflow-y-auto">
        {table.columns.length > 0 ? (
          table.columns.map((column, index) => (
            <div
              key={index}
              className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded hover:bg-muted/50 transition-colors"
            >
              <span className="text-foreground font-mono truncate">
                {column.name}
              </span>
              {column.dataType && (
                <span className="text-muted-foreground shrink-0">
                  {column.dataType}
                </span>
              )}
            </div>
          ))
        ) : (
          <div className="text-xs text-muted-foreground italic py-1">
            Sem colunas identificadas
          </div>
        )}
      </div>

      {/* Footer with transformation count */}
      {table.columns.some(c => c.transformations.length > 0) && (
        <div className="px-3 py-1.5 border-t border-border/50 bg-muted/30">
          <span className="text-xs text-muted-foreground">
            {table.columns.reduce((acc, c) => acc + c.transformations.length, 0)} transformacoes
          </span>
        </div>
      )}

      <Handle
        type="source"
        position={Position.Right}
        className="!w-3 !h-3 !bg-muted-foreground !border-2 !border-background"
      />
    </div>
  )
}

export const TableNode = memo(TableNodeComponent)
