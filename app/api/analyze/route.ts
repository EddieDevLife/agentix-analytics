import { streamText, Output } from 'ai'
import { validateReadonlySql } from '@/lib/databricks/sql'
import { LineageSchema } from '@/lib/lineage/types'
import { parseSQL } from '@/lib/lineage/local-parser'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'

// Rate limiting simples em memória
const rateLimitMap = new Map<string, { count: number; resetAt: number }>()

function checkRateLimit(ip: string): { allowed: boolean; retryAfter?: number } {
  const now = Date.now()
  const limit = ip === 'localhost' ? 100 : 20 // 20 req/min para produção, 100 para localhost
  const windowMs = 60 * 1000 // 1 minuto

  const current = rateLimitMap.get(ip)
  
  if (!current || now > current.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + windowMs })
    return { allowed: true }
  }

  if (current.count >= limit) {
    return { allowed: false, retryAfter: Math.ceil((current.resetAt - now) / 1000) }
  }

  current.count++
  return { allowed: true }
}

// Cleanup periódico (a cada 5 minutos)
setInterval(() => {
  const now = Date.now()
  for (const [key, value] of rateLimitMap.entries()) {
    if (now > value.resetAt) {
      rateLimitMap.delete(key)
    }
  }
}, 5 * 60 * 1000)

export async function POST(req: Request) {
  const authError = await requireAgentixAuth(req)
  if (authError) return authError

  // Rate limiting
  const clientIp = req.headers.get('x-forwarded-for') || 'unknown'
  const rateLimit = checkRateLimit(clientIp)
  
  if (!rateLimit.allowed) {
    return Response.json(
      { 
        error: 'Rate limit exceeded', 
        message: `Máximo de requisições atingido. Tente novamente em ${rateLimit.retryAfter}s` 
      },
      { 
        status: 429,
        headers: { 'Retry-After': String(rateLimit.retryAfter) }
      }
    )
  }

  const body = await req.json().catch(() => null) as { sql?: unknown; useLocalParser?: unknown } | null
  const sql = body?.sql
  const useLocalParser = body?.useLocalParser === true

  if (!sql || typeof sql !== 'string') {
    return Response.json({ error: 'SQL query is required' }, { status: 400 })
  }

  // Sanitização básica: trim e normalizar whitespace
  const sanitizedSql = sql.trim().replace(/\s+/g, ' ')

  if (!sanitizedSql) {
    return Response.json({ error: 'SQL query is required' }, { status: 400 })
  }

  if (sanitizedSql.length > 10000) {
    return Response.json({ error: 'SQL query too long (max 10000 characters)' }, { status: 400 })
  }

  const validation = validateReadonlySql(sanitizedSql)
  if (!validation.safe) {
    return Response.json(
      {
        error: 'Potentially destructive SQL detected',
        message: 'Only SELECT and read-only queries are allowed for analysis.',
        validation,
      },
      { status: 400 },
    )
  }

  // If local parser is requested, use it directly
  if (useLocalParser) {
    try {
      const lineage = await parseSQL(sanitizedSql)
      return Response.json(lineage)
    } catch (error) {
      return Response.json({
        error: error instanceof Error ? error.message : 'Falha no parser local'
      }, { status: 500 })
    }
  }

  // Try AI first, fallback to local parser
  try {
    const result = streamText({
      model: 'anthropic/claude-3-5-sonnet-20240620',
      output: Output.object({ schema: LineageSchema }),
      system: `You are an expert data engineer specializing in SQL analysis and data lineage.
Your task is to analyze SQL queries and extract detailed data lineage information.

IMPORTANT RULES:
1. Identify ALL tables mentioned in the query (source tables, target tables, CTEs, subqueries)
2. Extract column-level lineage showing how data flows from source to target
3. Identify transformation types:
   - "direct": Column is used as-is without transformation
   - "transform": Column undergoes calculation or function application
   - "aggregate": Column is used in aggregation (SUM, COUNT, AVG, etc.)
   - "join": Column is used as join condition
   - "filter": Column is used in WHERE/HAVING clause
4. Generate unique IDs for tables (use format: table_name_type, e.g., "customers_source")
5. Generate unique IDs for relationships (use format: from_table_column_to_table_column)
6. For CTEs, treat each CTE as a separate table node
7. Provide a clear summary explaining the data flow
8. Optionally include engineeringInsights with severity, breakRisk, criticalTables and recommendations for data engineering review

Be thorough and precise in your analysis.`,
      prompt: `Analyze the following SQL query and extract the complete data lineage:

\`\`\`sql
${sanitizedSql}
\`\`\`

Return a JSON object with:
- tables: Array of all tables/CTEs/subqueries with their columns
- relationships: Array of column-level data flows between tables
- summary: Brief description of what the query does
- queryType: Type of query (select, insert, update, delete, cte, union, other)`,
    })

    return result.toTextStreamResponse()
  } catch (error) {
    console.error('[DataLineage] AI analysis failed, falling back to local parser:', error)
    
    // Fallback to local parser
    try {
      const lineage = await parseSQL(sanitizedSql)
      return Response.json({
        ...lineage,
        summary: lineage.summary + ' (Analise local - IA indisponivel)',
      })
    } catch {
      return Response.json({ 
        error: 'Falha na analise. Verifique a sintaxe SQL.' 
      }, { status: 500 })
    }
  }
}
