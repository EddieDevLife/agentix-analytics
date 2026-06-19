import { z } from 'zod'

// Schema for AI output validation
export const ColumnSchema = z.object({
  name: z.string(),
  dataType: z.string().nullable(),
  transformations: z.array(z.string()),
})

export const TableSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(['source', 'target', 'cte', 'subquery']),
  schema: z.string().nullable(),
  columns: z.array(ColumnSchema),
})

export const RelationshipSchema = z.object({
  id: z.string(),
  from: z.object({
    table: z.string(),
    column: z.string(),
  }),
  to: z.object({
    table: z.string(),
    column: z.string(),
  }),
  type: z.enum(['direct', 'transform', 'aggregate', 'join', 'filter']),
  transformation: z.string().nullable(),
})

export const LineageSchema = z.object({
  tables: z.array(TableSchema),
  relationships: z.array(RelationshipSchema),
  summary: z.string(),
  queryType: z.enum(['select', 'insert', 'update', 'delete', 'cte', 'union', 'other']),
  engineeringInsights: z.object({
    severity: z.enum(['low', 'medium', 'high', 'critical']),
    breakRisk: z.number().min(0).max(100),
    criticalTables: z.array(z.string()),
    recommendations: z.array(z.string()),
  }).optional(),
})

// TypeScript types derived from Zod schemas
export type Column = z.infer<typeof ColumnSchema>
export type Table = z.infer<typeof TableSchema>
export type Relationship = z.infer<typeof RelationshipSchema>
export type Lineage = z.infer<typeof LineageSchema>

// React Flow node types
export type TableNodeData = Record<string, unknown> & {
  table: Table
  isSelected: boolean
  isHighlighted: boolean
}

export type ColumnNodeData = Record<string, unknown> & {
  column: Column
  tableName: string
  isSelected: boolean
  isHighlighted: boolean
}

// React Flow edge types
export type LineageEdgeData = Record<string, unknown> & {
  relationship: Relationship
  isHighlighted: boolean
}

// Analysis state
export type AnalysisStatus = 'idle' | 'analyzing' | 'success' | 'error'

export type AnalysisState = {
  status: AnalysisStatus
  lineage: Lineage | null
  error: string | null
}
