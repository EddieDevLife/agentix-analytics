import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Lineage } from '@/lib/lineage/types'

export type StudioLineageRecord = {
  id: string
  productSlug: string
  runId: string
  createdAt: string
  parserUsed: 'ai' | 'local'
  sql: string
  queryType: Lineage['queryType']
  summary: string
  tablesCount: number
  relationshipsCount: number
  lineage: Lineage
}

export type LineageBaseline = {
  productSlug: string
  createdAt: string
  sql?: string
  lineage: Lineage
}

export type LineageComparison = {
  hasBaseline: boolean
  status: 'no_baseline' | 'unchanged' | 'changed'
  riskLevel: 'low' | 'medium' | 'high'
  summary: string
  addedTables: string[]
  removedTables: string[]
  addedRelationships: string[]
  removedRelationships: string[]
  changedColumns: Array<{
    table: string
    added: string[]
    removed: string[]
  }>
}

const maxHistoryRecords = 100

export function saveStudioHistoryRecord(input: {
  productSlug?: string
  runId?: string
  parserUsed?: 'ai' | 'local'
  sql: string
  lineage: Lineage
}): StudioLineageRecord {
  const productSlug = normalizeSlug(input.productSlug || 'default-data-product')
  const runId = input.runId?.trim() || `local-${Date.now()}`
  const record: StudioLineageRecord = {
    id: `${productSlug}:${runId}:${Date.now()}`,
    productSlug,
    runId,
    createdAt: new Date().toISOString(),
    parserUsed: input.parserUsed || 'ai',
    sql: input.sql,
    queryType: input.lineage.queryType,
    summary: input.lineage.summary,
    tablesCount: input.lineage.tables.length,
    relationshipsCount: input.lineage.relationships.length,
    lineage: input.lineage,
  }

  const records = [record, ...readHistoryRecords().filter((item) => item.id !== record.id)]
    .slice(0, maxHistoryRecords)
  writeJson(historyPath(), records)
  return record
}

export function readHistoryRecords(productSlug?: string, limit = 50): StudioLineageRecord[] {
  const data = readJson(historyPath(), [])
  const records = Array.isArray(data) ? data.filter(isStudioLineageRecord) : []
  const normalizedProduct = productSlug ? normalizeSlug(productSlug) : null
  return records
    .filter((record) => !normalizedProduct || record.productSlug === normalizedProduct)
    .slice(0, Math.max(1, Math.min(200, limit)))
}

export function saveBaseline(input: {
  productSlug?: string
  sql?: string
  lineage: Lineage
}): LineageBaseline {
  const baseline: LineageBaseline = {
    productSlug: normalizeSlug(input.productSlug || 'default-data-product'),
    createdAt: new Date().toISOString(),
    sql: input.sql,
    lineage: input.lineage,
  }
  const baselines = readBaselines()
  baselines[baseline.productSlug] = baseline
  writeJson(baselinePath(), baselines)
  return baseline
}

export function readBaseline(productSlug?: string): LineageBaseline | null {
  const baselines = readBaselines()
  const normalizedProduct = normalizeSlug(productSlug || 'default-data-product')
  const baseline = baselines[normalizedProduct]
  return isLineageBaseline(baseline) ? baseline : null
}

export function compareWithBaseline(productSlug: string | undefined, current: Lineage): LineageComparison {
  const baseline = readBaseline(productSlug)
  if (!baseline) {
    return {
      hasBaseline: false,
      status: 'no_baseline',
      riskLevel: 'low',
      summary: 'Nenhum baseline salvo para este produto.',
      addedTables: [],
      removedTables: [],
      addedRelationships: [],
      removedRelationships: [],
      changedColumns: [],
    }
  }

  const baselineTables = tableMap(baseline.lineage)
  const currentTables = tableMap(current)
  const addedTables = diffSet(currentTables.keys(), baselineTables.keys())
  const removedTables = diffSet(baselineTables.keys(), currentTables.keys())

  const baselineRelationships = relationshipSet(baseline.lineage)
  const currentRelationships = relationshipSet(current)
  const addedRelationships = diffSet(currentRelationships.values(), baselineRelationships.values())
  const removedRelationships = diffSet(baselineRelationships.values(), currentRelationships.values())

  const changedColumns = Array.from(currentTables.entries()).flatMap(([tableName, currentColumns]) => {
    const baselineColumns = baselineTables.get(tableName)
    if (!baselineColumns) return []

    const added = diffSet(currentColumns.values(), baselineColumns.values())
    const removed = diffSet(baselineColumns.values(), currentColumns.values())
    return added.length || removed.length ? [{ table: tableName, added, removed }] : []
  })

  const changeCount = addedTables.length + removedTables.length + addedRelationships.length + removedRelationships.length +
    changedColumns.reduce((total, item) => total + item.added.length + item.removed.length, 0)
  const riskLevel: LineageComparison['riskLevel'] =
    removedTables.length || removedRelationships.length || changeCount >= 8 ? 'high' : changeCount >= 3 ? 'medium' : 'low'

  return {
    hasBaseline: true,
    status: changeCount === 0 ? 'unchanged' : 'changed',
    riskLevel,
    summary: changeCount === 0
      ? 'Linhagem atual sem diferencas em relacao ao baseline.'
      : `${changeCount} diferenca(s) encontradas em relacao ao baseline.`,
    addedTables,
    removedTables,
    addedRelationships,
    removedRelationships,
    changedColumns,
  }
}

function historyPath(): string {
  return join(process.cwd(), '.agentix', 'studio-lineage-history.json')
}

function baselinePath(): string {
  return join(process.cwd(), '.agentix', 'studio-lineage-baselines.json')
}

function readBaselines(): Record<string, unknown> {
  const data = readJson(baselinePath(), {})
  return data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : {}
}

function readJson(path: string, fallback: unknown): unknown {
  if (!existsSync(path)) return fallback
  try {
    return JSON.parse(readFileSync(path, 'utf-8'))
  } catch {
    return fallback
  }
}

function writeJson(path: string, value: unknown) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(value, null, 2), 'utf-8')
}

function normalizeSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'default-data-product'
}

function tableMap(lineage: Lineage): Map<string, Set<string>> {
  return new Map(lineage.tables.map((table) => [
    table.schema ? `${table.schema}.${table.name}` : table.name,
    new Set(table.columns.map((column) => column.name)),
  ]))
}

function relationshipSet(lineage: Lineage): Set<string> {
  return new Set(lineage.relationships.map((relationship) => [
    relationship.from.table,
    relationship.from.column,
    relationship.to.table,
    relationship.to.column,
    relationship.type,
  ].join('::')))
}

function diffSet(source: Iterable<string>, target: Iterable<string>): string[] {
  const targetSet = new Set(target)
  return Array.from(source).filter((item) => !targetSet.has(item)).sort()
}

function isStudioLineageRecord(value: unknown): value is StudioLineageRecord {
  if (!value || typeof value !== 'object') return false
  const record = value as Partial<StudioLineageRecord>
  return typeof record.id === 'string' &&
    typeof record.productSlug === 'string' &&
    typeof record.runId === 'string' &&
    typeof record.createdAt === 'string' &&
    Boolean(record.lineage)
}

function isLineageBaseline(value: unknown): value is LineageBaseline {
  if (!value || typeof value !== 'object') return false
  const baseline = value as Partial<LineageBaseline>
  return typeof baseline.productSlug === 'string' &&
    typeof baseline.createdAt === 'string' &&
    Boolean(baseline.lineage)
}
