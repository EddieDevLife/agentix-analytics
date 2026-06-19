import type { DatabricksSqlValidation } from '@/lib/databricks/types'

const allowedPrefixes = ['select', 'with', 'show', 'describe', 'desc', 'explain']
const blockedTokens = [
  'alter',
  'copy',
  'create',
  'delete',
  'drop',
  'insert',
  'merge',
  'optimize',
  'refresh',
  'replace',
  'restore',
  'truncate',
  'update',
  'vacuum',
]

export function validateReadonlySql(statement: string): DatabricksSqlValidation {
  const normalizedStatement = statement.trim()
  const normalizedForScan = maskSqlStringLiterals(stripSqlComments(normalizedStatement)).toLowerCase()
  const errors: string[] = []
  const warnings: string[] = []

  if (!normalizedStatement) {
    errors.push('SQL statement is required.')
  }

  if (hasMultipleStatements(normalizedStatement)) {
    errors.push('Only one SQL statement is allowed in preview mode.')
  }

  const firstToken = normalizedForScan.match(/^[a-z]+/)?.[0] || ''
  if (firstToken && !allowedPrefixes.includes(firstToken)) {
    errors.push('Only SELECT, WITH, SHOW, DESCRIBE and EXPLAIN are allowed in preview mode.')
  }

  const blockedToken = blockedTokens.find((token) => new RegExp(`\\b${token}\\b`).test(normalizedForScan))
  if (blockedToken) {
    errors.push(`Blocked SQL token detected: ${blockedToken}.`)
  }

  if (
    /\bfrom\b/.test(normalizedForScan) &&
    !/\blimit\b/.test(normalizedForScan) &&
    ['select', 'with'].includes(firstToken)
  ) {
    warnings.push('Preview SQL should include LIMIT to control result size.')
  }

  return {
    safe: errors.length === 0,
    errors,
    warnings,
    normalizedStatement,
  }
}

export function buildAiExtractSql(params: {
  sourceType: 'text' | 'table'
  text?: string
  tableName?: string
  contentColumn?: string
  extractionSchema: string
  instructions?: string
  limit?: number
  enableCitations?: boolean
  enableConfidenceScores?: boolean
}): string {
  const options = [
    "'version'",
    "'2.1'",
    params.instructions?.trim() ? "'instructions'" : undefined,
    params.instructions?.trim() ? sqlString(params.instructions.trim()) : undefined,
    params.enableCitations ? "'enableCitations'" : undefined,
    params.enableCitations ? "'true'" : undefined,
    params.enableConfidenceScores ? "'enableConfidenceScores'" : undefined,
    params.enableConfidenceScores ? "'true'" : undefined,
  ].filter(Boolean).join(', ')

  const schema = sqlString(params.extractionSchema.trim())

  if (params.sourceType === 'text') {
    return [
      'SELECT',
      '  ai_extract(',
      `    ${sqlString(params.text || '')},`,
      `    ${schema},`,
      `    options => map(${options})`,
      '  ) AS extracted',
    ].join('\n')
  }

  const tableName = sanitizeQualifiedName(params.tableName || '')
  const contentColumn = sanitizeIdentifier(params.contentColumn || '')
  const limit = clampLimit(params.limit)

  return [
    'SELECT',
    `  ${contentColumn} AS source_content,`,
    '  ai_extract(',
    `    ${contentColumn},`,
    `    ${schema},`,
    `    options => map(${options})`,
    '  ) AS extracted',
    `FROM ${tableName}`,
    `LIMIT ${limit}`,
  ].join('\n')
}

export function validateAiExtractRequest(params: {
  sourceType: 'text' | 'table'
  text?: string
  tableName?: string
  contentColumn?: string
  extractionSchema: string
}): string[] {
  const errors: string[] = []

  if (params.sourceType === 'text' && !params.text?.trim()) {
    errors.push('Text input is required for text extraction.')
  }

  if (params.sourceType === 'table') {
    if (!params.tableName?.trim()) errors.push('Table name is required for table extraction.')
    if (!params.contentColumn?.trim()) errors.push('Content column is required for table extraction.')
  }

  try {
    JSON.parse(params.extractionSchema)
  } catch {
    errors.push('Extraction schema must be valid JSON.')
  }

  return errors
}

function stripSqlComments(statement: string): string {
  return statement
    .replace(/--.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .trim()
}

function hasMultipleStatements(statement: string): boolean {
  const withoutTrailingSemicolon = maskSqlStringLiterals(stripSqlComments(statement)).trim().replace(/;+\s*$/, '')
  return withoutTrailingSemicolon.includes(';')
}

function maskSqlStringLiterals(statement: string): string {
  return statement.replace(/'(?:''|[^'])*'/g, "''")
}

function sqlString(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}

function sanitizeIdentifier(value: string): string {
  const trimmed = value.trim()
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(trimmed)) {
    throw new Error('Invalid Databricks column identifier.')
  }
  return trimmed
}

function sanitizeQualifiedName(value: string): string {
  const trimmed = value.trim()
  const parts = trimmed.split('.')
  if (
    parts.length < 1 ||
    parts.length > 3 ||
    parts.some((part) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(part))
  ) {
    throw new Error('Invalid Databricks table name.')
  }
  return parts.join('.')
}

function clampLimit(value?: number): number {
  if (!value || Number.isNaN(value)) return 10
  return Math.min(Math.max(Math.floor(value), 1), 100)
}
