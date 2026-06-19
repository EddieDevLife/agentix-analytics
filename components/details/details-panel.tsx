'use client'

import { Table2, Database, Layers, GitBranch, Columns, ArrowRight, Combine, BarChart2, Link2, Filter, Info, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import type { Table, Lineage } from '@/lib/lineage/types'
import { cn } from '@/lib/utils'

const typeIcons = {
  source: Database,
  target: Table2,
  cte: Layers,
  subquery: GitBranch,
}

const typeLabels = {
  source: 'Tabela Origem',
  target: 'Tabela Destino',
  cte: 'CTE (Common Table Expression)',
  subquery: 'Subquery',
}

const typeColors = {
  source: 'bg-[var(--node-source)]/20 text-[var(--node-source)] border-[var(--node-source)]/30',
  target: 'bg-[var(--node-target)]/20 text-[var(--node-target)] border-[var(--node-target)]/30',
  cte: 'bg-[var(--node-cte)]/20 text-[var(--node-cte)] border-[var(--node-cte)]/30',
  subquery: 'bg-[var(--node-subquery)]/20 text-[var(--node-subquery)] border-[var(--node-subquery)]/30',
}

const transformTypeIcons = {
  direct: ArrowRight,
  transform: Combine,
  aggregate: BarChart2,
  join: Link2,
  filter: Filter,
}

const transformTypeLabels = {
  direct: 'Direto',
  transform: 'Transformacao',
  aggregate: 'Agregacao',
  join: 'Join',
  filter: 'Filtro',
}

type DetailsPanelProps = {
  selectedTable: Table | null
  lineage: Lineage | null
  onClose?: () => void
}

export function DetailsPanel({ selectedTable, lineage, onClose }: DetailsPanelProps) {
  if (!selectedTable) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center">
        <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-4">
          <Info className="h-6 w-6 text-muted-foreground" />
        </div>
        <h3 className="font-medium text-foreground">Selecione um elemento</h3>
        <p className="text-sm text-muted-foreground mt-1">
          Clique em uma tabela no grafo para ver os detalhes
        </p>
      </div>
    )
  }

  const Icon = typeIcons[selectedTable.type]
  const selectedKeys = new Set([
    selectedTable.id,
    selectedTable.name,
    selectedTable.schema ? `${selectedTable.schema}.${selectedTable.name}` : '',
  ].filter(Boolean))
  
  // Find relationships for this table
  const incomingRelationships = lineage?.relationships.filter(
    (r) => selectedKeys.has(r.to.table)
  ) || []
  
  const outgoingRelationships = lineage?.relationships.filter(
    (r) => selectedKeys.has(r.from.table)
  ) || []

  // Find related tables
  const incomingTables = incomingRelationships.map((r) => 
    lineage?.tables.find((t) => t.id === r.from.table || t.name === r.from.table)
  ).filter(Boolean)

  const outgoingTables = outgoingRelationships.map((r) => 
    lineage?.tables.find((t) => t.id === r.to.table || t.name === r.to.table)
  ).filter(Boolean)

  return (
    <ScrollArea className="h-full">
      <div className="p-4 space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-3">
            <div className={cn('p-2 rounded-lg', typeColors[selectedTable.type])}>
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-semibold text-foreground">
                {selectedTable.schema ? `${selectedTable.schema}.` : ''}{selectedTable.name}
              </h2>
              <p className="text-sm text-muted-foreground">
                {typeLabels[selectedTable.type]}
              </p>
            </div>
          </div>
          {onClose && (
            <Button variant="ghost" size="icon" onClick={onClose} className="h-8 w-8">
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>

        <Separator />

        {/* Columns */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Columns className="h-4 w-4 text-muted-foreground" />
            <h3 className="font-medium text-sm">Colunas ({selectedTable.columns.length})</h3>
          </div>
          
          {selectedTable.columns.length > 0 ? (
            <div className="space-y-2">
              {selectedTable.columns.map((column, index) => (
                <div
                  key={index}
                  className="p-3 rounded-lg bg-muted/50 border border-border/50 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <code className="text-sm font-mono text-foreground">
                      {column.name}
                    </code>
                    {column.dataType && (
                      <Badge variant="secondary" className="text-xs font-mono">
                        {column.dataType}
                      </Badge>
                    )}
                  </div>
                  
                  {column.transformations.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {column.transformations.map((t, i) => (
                        <Badge key={i} variant="outline" className="text-xs">
                          {t}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground italic">
              Nenhuma coluna identificada
            </p>
          )}
        </div>

        {/* Incoming Relationships */}
        {incomingRelationships.length > 0 && (
          <>
            <Separator />
            <div>
              <div className="flex items-center gap-2 mb-3">
                <ArrowRight className="h-4 w-4 text-muted-foreground rotate-180" />
                <h3 className="font-medium text-sm">
                  Recebe dados de ({incomingRelationships.length})
                </h3>
              </div>
              
              <div className="space-y-2">
                {incomingRelationships.map((rel) => {
                  const sourceTable = incomingTables.find((t) => t?.id === rel.from.table)
                  const TransformIcon = transformTypeIcons[rel.type]
                  
                  return (
                    <div
                      key={rel.id}
                      className="p-3 rounded-lg bg-muted/30 border border-border/50 space-y-1"
                    >
                      <div className="flex items-center gap-2">
                        <TransformIcon className="h-3.5 w-3.5 text-muted-foreground" />
                        <span className="text-xs text-muted-foreground">
                          {transformTypeLabels[rel.type]}
                        </span>
                      </div>
                      <div className="text-sm">
                        <span className="font-mono text-foreground">
                          {sourceTable?.name || rel.from.table}
                        </span>
                        <span className="text-muted-foreground">.</span>
                        <span className="font-mono text-primary">
                          {rel.from.column}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </>
        )}

        {/* Outgoing Relationships */}
        {outgoingRelationships.length > 0 && (
          <>
            <Separator />
            <div>
              <div className="flex items-center gap-2 mb-3">
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
                <h3 className="font-medium text-sm">
                  Envia dados para ({outgoingRelationships.length})
                </h3>
              </div>
              
              <div className="space-y-2">
                {outgoingRelationships.map((rel) => {
                  const targetTable = outgoingTables.find((t) => t?.id === rel.to.table)
                  const TransformIcon = transformTypeIcons[rel.type]
                  
                  return (
                    <div
                      key={rel.id}
                      className="p-3 rounded-lg bg-muted/30 border border-border/50 space-y-1"
                    >
                      <div className="flex items-center gap-2">
                        <TransformIcon className="h-3.5 w-3.5 text-muted-foreground" />
                        <span className="text-xs text-muted-foreground">
                          {transformTypeLabels[rel.type]}
                        </span>
                      </div>
                      <div className="text-sm">
                        <span className="font-mono text-foreground">
                          {targetTable?.name || rel.to.table}
                        </span>
                        <span className="text-muted-foreground">.</span>
                        <span className="font-mono text-primary">
                          {rel.to.column}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </ScrollArea>
  )
}
