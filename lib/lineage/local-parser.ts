'use server'

import { Parser } from 'node-sql-parser'
import type { Lineage, Table, Relationship, Column } from './types'

const parser = new Parser()

interface ParsedColumn {
  expr: {
    type: string
    table?: string
    column?: unknown
    name?: string
    args?: { value: { column?: string; table?: string }[] }
  }
  as?: string
}

interface ParsedFrom {
  table?: string
  as?: string
  db?: string
  expr?: { ast: ParsedAST }
  on?: { left: { table?: string; column: string }; right: { table?: string; column: string } }
}

interface ParsedWhere {
  left?: { table?: string; column?: string }
  right?: { table?: string; column?: string }
  type?: string
}

interface ParsedAST {
  type: string
  columns?: ParsedColumn[] | string
  from?: ParsedFrom[]
  where?: ParsedWhere
  groupby?: { column: string; table?: string }[]
  with?: { name: { value: string }; stmt: { ast: ParsedAST } }[]
  _next?: ParsedAST
  set?: { column: string; value: { column?: string; table?: string } }[]
  table?: { table: string; db?: string }[]
}

type TableType = 'source' | 'target' | 'cte' | 'subquery'

export async function parseSQL(sql: string): Promise<Lineage> {
  try {
    const ast = parser.astify(sql, { database: 'PostgreSQL' }) as ParsedAST | ParsedAST[]
    const statements = Array.isArray(ast) ? ast : [ast]
    
    const tables: Map<string, Table> = new Map()
    const relationships: Relationship[] = []
    let queryType: Lineage['queryType'] = 'other'

    for (const stmt of statements) {
      processStatement(stmt, tables, relationships)
      queryType = detectQueryType(stmt, queryType)
    }

    // Create summary
    const tableList = Array.from(tables.values())
    const sourceCount = tableList.filter(t => t.type === 'source').length
    const targetCount = tableList.filter(t => t.type === 'target').length
    const cteCount = tableList.filter(t => t.type === 'cte').length
    
    let summary = `Query ${queryType.toUpperCase()} com `
    const parts: string[] = []
    if (sourceCount > 0) parts.push(`${sourceCount} tabela(s) fonte`)
    if (targetCount > 0) parts.push(`${targetCount} tabela(s) destino`)
    if (cteCount > 0) parts.push(`${cteCount} CTE(s)`)
    if (relationships.length > 0) parts.push(`${relationships.length} fluxo(s) de dados`)
    summary += parts.join(', ') + '.'

    return {
      tables: tableList,
      relationships,
      summary,
      queryType,
    }
  } catch (error) {
    console.error('[v0] SQL Parse error:', error)
    // Return a minimal valid response on parse error
    return createFallbackLineage(sql)
  }
}

function processStatement(
  stmt: ParsedAST,
  tables: Map<string, Table>,
  relationships: Relationship[]
) {
  // Process CTEs first
  if (stmt.with) {
    for (const cte of stmt.with) {
      const cteName = cte.name.value
      const cteTable = createTable(cteName, 'cte')
      
      if (cte.stmt?.ast?.columns && Array.isArray(cte.stmt.ast.columns)) {
        for (const col of cte.stmt.ast.columns) {
          const colName = col.as || getColumnName(col.expr?.column) || getColumnName(col.expr) || 'unknown'
          cteTable.columns.push(createColumn(colName, detectTransformation(col)))
        }
      }
      
      tables.set(cteName, cteTable)
      
      // Process CTE's internal statement
      if (cte.stmt?.ast) {
        processStatement(cte.stmt.ast, tables, relationships)
      }
    }
  }

  // Process FROM clause
  if (stmt.from) {
    for (const from of stmt.from) {
      if (from.table) {
        const tableName = from.as || from.table
        if (!tables.has(tableName)) {
          const table = createTable(tableName, 'source', from.db || null)
          tables.set(tableName, table)
        }
      }
      
      // Process subqueries
      if (from.expr?.ast) {
        const subqueryName = from.as || `subquery_${tables.size}`
        const subqueryTable = createTable(subqueryName, 'subquery')
        tables.set(subqueryName, subqueryTable)
        processStatement(from.expr.ast, tables, relationships)
      }

      // Process JOIN conditions
      if (from.on) {
        const rel = createRelationship(
          from.on.left.table || '',
          from.on.left.column,
          from.on.right.table || '',
          from.on.right.column,
          'join'
        )
        relationships.push(rel)
      }
    }
  }

  // Process SELECT columns
  if (stmt.columns && Array.isArray(stmt.columns)) {
    // Create or get result table
    const resultTableName = '_result'
    if (!tables.has(resultTableName)) {
      tables.set(resultTableName, createTable(resultTableName, 'target'))
    }
    const resultTable = tables.get(resultTableName)!

    for (const col of stmt.columns) {
      const outputName = col.as || getColumnName(col.expr?.column) || getColumnName(col.expr) || 'expr'
      const transformation = detectTransformation(col)
      resultTable.columns.push(createColumn(outputName, transformation))

      // Create relationship if we can trace the source
      const sourceCol = getColumnName(col.expr?.column)
      if (col.expr?.table && sourceCol) {
        const sourceTable = col.expr.table
        
        // Ensure source table has this column
        const srcTable = tables.get(sourceTable)
        if (srcTable && !srcTable.columns.find(c => c.name === sourceCol)) {
          srcTable.columns.push(createColumn(sourceCol, []))
        }

        relationships.push(createRelationship(
          sourceTable,
          sourceCol,
          resultTableName,
          outputName,
          transformation.length > 0 ? 'transform' : 'direct'
        ))
      }

      // Handle aggregation functions
      if (col.expr?.type === 'aggr_func' && col.expr.args?.value) {
        for (const arg of col.expr.args.value) {
          if (arg.column && arg.table) {
            relationships.push(createRelationship(
              arg.table,
              arg.column,
              resultTableName,
              outputName,
              'aggregate'
            ))
          }
        }
      }
    }
  }

  // Process WHERE clause for filter relationships
  if (stmt.where) {
    processWhere(stmt.where, tables)
  }

  // Process GROUP BY
  if (stmt.groupby) {
    for (const gb of stmt.groupby) {
      if (gb.table && gb.column) {
        // Ensure column exists
        const srcTable = tables.get(gb.table)
        if (srcTable && !srcTable.columns.find(c => c.name === gb.column)) {
          srcTable.columns.push(createColumn(gb.column, ['GROUP BY']))
        }
      }
    }
  }

  // Process UNION
  if (stmt._next) {
    processStatement(stmt._next, tables, relationships)
  }

  // Process INSERT/UPDATE target
  if (stmt.table && Array.isArray(stmt.table)) {
    for (const t of stmt.table) {
      if (!tables.has(t.table)) {
        tables.set(t.table, createTable(t.table, 'target', t.db || null))
      } else {
        // Change existing to target
        const existing = tables.get(t.table)!
        existing.type = 'target'
      }
    }
  }

  // Process UPDATE SET
  if (stmt.set) {
    for (const s of stmt.set) {
      if (s.value?.table && s.value?.column && stmt.table?.[0]) {
        relationships.push(createRelationship(
          s.value.table,
          s.value.column,
          stmt.table[0].table,
          s.column,
          'transform'
        ))
      }
    }
  }
}

function processWhere(
  where: ParsedWhere,
  tables: Map<string, Table>
) {
  if (where.left?.table && where.left?.column) {
    // Mark as filter
    const table = tables.get(where.left.table)
    if (table) {
      const col = table.columns.find(c => c.name === where.left?.column)
      if (col) {
        col.transformations.push('FILTER')
      } else {
        table.columns.push(createColumn(where.left.column, ['FILTER']))
      }
    }
  }
}

function createTable(name: string, type: TableType, schema: string | null = null): Table {
  return {
    id: `${name}_${type}`,
    name,
    type,
    schema,
    columns: [],
  }
}

function createColumn(name: string, transformations: string[]): Column {
  return {
    name,
    dataType: null,
    transformations,
  }
}

function createRelationship(
  fromTable: string,
  fromColumn: string,
  toTable: string,
  toColumn: string,
  type: Relationship['type']
): Relationship {
  return {
    id: `${fromTable}_${fromColumn}_to_${toTable}_${toColumn}`,
    from: { table: fromTable, column: fromColumn },
    to: { table: toTable, column: toColumn },
    type,
    transformation: type === 'direct' ? null : type.toUpperCase(),
  }
}

function detectTransformation(col: ParsedColumn): string[] {
  const transformations: string[] = []
  
  if (!col.expr) return transformations
  
  const type = col.expr.type
  
  if (type === 'aggr_func') {
    transformations.push(col.expr.name?.toUpperCase() || 'AGGREGATE')
  } else if (type === 'function') {
    transformations.push(col.expr.name?.toUpperCase() || 'FUNCTION')
  } else if (type === 'case') {
    transformations.push('CASE')
  } else if (type === 'binary_expr') {
    transformations.push('CALCULATION')
  } else if (type === 'cast') {
    transformations.push('CAST')
  }
  
  return transformations
}

function getColumnName(value: unknown): string | null {
  if (typeof value === 'string') return value
  if (typeof value === 'number') return String(value)
  if (!value || typeof value !== 'object') return null

  const record = value as Record<string, unknown>
  return (
    getColumnName(record.column) ||
    getColumnName(record.value) ||
    getColumnName(record.name) ||
    getColumnName(record.expr) ||
    null
  )
}

function detectQueryType(stmt: ParsedAST, current: Lineage['queryType']): Lineage['queryType'] {
  const type = stmt.type?.toLowerCase()
  
  if (stmt.with) return 'cte'
  if (stmt._next) return 'union'
  if (type === 'select') return current === 'other' ? 'select' : current
  if (type === 'insert') return 'insert'
  if (type === 'update') return 'update'
  if (type === 'delete') return 'delete'
  
  return current
}

function createFallbackLineage(sql: string): Lineage {
  // Simple regex-based fallback for when parser fails
  const tables: Table[] = []
  const relationships: Relationship[] = []
  
  // Extract table names from common patterns
  const fromMatches = sql.match(/FROM\s+([a-zA-Z_][a-zA-Z0-9_]*)/gi) || []
  const joinMatches = sql.match(/JOIN\s+([a-zA-Z_][a-zA-Z0-9_]*)/gi) || []
  
  const tableNames = new Set<string>()
  
  for (const match of [...fromMatches, ...joinMatches]) {
    const name = match.split(/\s+/)[1]
    if (name && !tableNames.has(name.toLowerCase())) {
      tableNames.add(name.toLowerCase())
      tables.push(createTable(name, 'source'))
    }
  }
  
  // Detect query type
  let queryType: Lineage['queryType'] = 'other'
  if (/^\s*SELECT/i.test(sql)) queryType = 'select'
  else if (/^\s*INSERT/i.test(sql)) queryType = 'insert'
  else if (/^\s*UPDATE/i.test(sql)) queryType = 'update'
  else if (/^\s*DELETE/i.test(sql)) queryType = 'delete'
  else if (/WITH\s+/i.test(sql)) queryType = 'cte'

  return {
    tables,
    relationships,
    summary: `Query analisada com parser basico. ${tables.length} tabela(s) identificada(s).`,
    queryType,
  }
}
