import {
  listUnityCatalogs,
  listUnitySchemas,
  listUnityTables,
  listUnityVolumes,
  listDatabricksJobs,
  listDatabricksPipelines,
  getDatabricksConnectionStatus,
} from '@/lib/databricks/client'
import type {
  TableInfo,
  JobInfo,
  PipelineStatus,
} from '@/lib/databricks/types'

export type ArchNodeType = 'catalog' | 'schema' | 'table' | 'volume' | 'job' | 'pipeline'

export type ArchNode = {
  id: string
  type: ArchNodeType
  label: string
  fullName: string
  parentId?: string
  metadata: Record<string, unknown>
  status: 'healthy' | 'warning' | 'error' | 'info'
}

export type ArchEdge = {
  id: string
  source: string
  target: string
  type: 'contains' | 'runs_on' | 'reads' | 'writes' | 'transforms'
  label?: string
}

export type ArchitectureGraph = {
  nodes: ArchNode[]
  edges: ArchEdge[]
  generatedAt: string
  summary: {
    totalNodes: number
    totalEdges: number
    byType: Record<string, number>
  }
}

export async function generateArchitectureGraph(): Promise<ArchitectureGraph> {
  const connectionStatus = getDatabricksConnectionStatus()
  if (!connectionStatus.configured) {
    return {
      nodes: [],
      edges: [],
      generatedAt: new Date().toISOString(),
      summary: { totalNodes: 0, totalEdges: 0, byType: {} },
    }
  }

  const nodes: ArchNode[] = []
  const edges: ArchEdge[] = []

  // Fetch catalogs
  const catalogsResult = await listUnityCatalogs()
  if (!catalogsResult.ok) {
    return {
      nodes: [],
      edges: [],
      generatedAt: new Date().toISOString(),
      summary: { totalNodes: 0, totalEdges: 0, byType: {} },
    }
  }

  // Build hierarchy: catalogs -> schemas -> tables/volumes
  for (const catalog of catalogsResult.catalogs) {
    const catalogId = `catalog:${catalog.name}`
    nodes.push({
      id: catalogId,
      type: 'catalog',
      label: catalog.name,
      fullName: catalog.name,
      metadata: {
        owner: catalog.owner,
        comment: catalog.comment,
        metastoreId: catalog.metastore_id,
      },
      status: 'healthy',
    })

    const schemasResult = await listUnitySchemas(catalog.name)
    if (schemasResult.ok) {
      for (const schema of schemasResult.schemas) {
        const schemaId = `schema:${schema.full_name}`
        nodes.push({
          id: schemaId,
          type: 'schema',
          label: schema.name,
          fullName: schema.full_name,
          parentId: catalogId,
          metadata: {
            owner: schema.owner,
            comment: schema.comment,
          },
          status: 'info',
        })

        edges.push({
          id: `edge:${catalogId}->${schemaId}`,
          source: catalogId,
          target: schemaId,
          type: 'contains',
        })

        // Tables
        const tablesResult = await listUnityTables(catalog.name, schema.name)
        if (tablesResult.ok) {
          for (const table of tablesResult.tables) {
            const tableId = `table:${table.full_name}`
            const tableStatus = getTableStatus(table)

            nodes.push({
              id: tableId,
              type: 'table',
              label: table.name,
              fullName: table.full_name,
              parentId: schemaId,
              metadata: {
                tableType: table.table_type,
                owner: table.owner,
                comment: table.comment,
                columnsCount: table.columns?.length || 0,
                columns: table.columns?.map((c) => ({ name: c.name, type: c.type })) || [],
                storageLocation: table.storage_location,
              },
              status: tableStatus,
            })

            edges.push({
              id: `edge:${schemaId}->${tableId}`,
              source: schemaId,
              target: tableId,
              type: 'contains',
            })
          }
        }

        // Volumes
        const volumesResult = await listUnityVolumes(catalog.name, schema.name)
        if (volumesResult.ok) {
          for (const volume of volumesResult.volumes) {
            const volumeId = `volume:${volume.full_name}`
            nodes.push({
              id: volumeId,
              type: 'volume',
              label: volume.name,
              fullName: volume.full_name,
              parentId: schemaId,
              metadata: {
                volumeType: volume.volume_type,
                owner: volume.owner,
                storageLocation: volume.storage_location,
              },
              status: 'info',
            })

            edges.push({
              id: `edge:${schemaId}->${volumeId}`,
              source: schemaId,
              target: volumeId,
              type: 'contains',
            })
          }
        }
      }
    }
  }

  // Fetch jobs
  const jobsResult = await listDatabricksJobs(50)
  if (jobsResult.ok && jobsResult.jobs) {
    for (const job of jobsResult.jobs) {
      const jobId = `job:${job.job_id}`
      const jobStatus = getJobStatus(job)

      nodes.push({
        id: jobId,
        type: 'job',
        label: job.name,
        fullName: `Job #${job.job_id}`,
        metadata: {
          creatorUserName: job.creator_user_name,
          schedule: job.schedule,
          maxConcurrentRuns: job.max_concurrent_runs,
          tasksCount: job.tasks?.length || 0,
          description: job.description,
        },
        status: jobStatus,
      })

      // Try to connect jobs to tables they reference (based on task names/descriptions)
      if (job.tasks) {
        for (const task of job.tasks) {
          // Look for table references in task names or descriptions
          const tableName = extractTableReference(task)
          if (tableName) {
            const tableId = `table:${tableName}`
            const existingTable = nodes.find((n) => n.id === tableId)
            if (existingTable) {
              edges.push({
                id: `edge:${jobId}->${tableId}`,
                source: jobId,
                target: tableId,
                type: 'runs_on',
                label: task.task_key,
              })
            }
          }
        }
      }
    }
  }

  // Fetch pipelines
  const pipelinesResult = await listDatabricksPipelines(25)
  if (pipelinesResult.ok && pipelinesResult.pipelines) {
    for (const pipeline of pipelinesResult.pipelines) {
      const pipelineId = `pipeline:${pipeline.pipeline_id}`
      const pipelineStatus = getPipelineStatus(pipeline)

      nodes.push({
        id: pipelineId,
        type: 'pipeline',
        label: pipeline.name,
        fullName: `Pipeline: ${pipeline.name}`,
        metadata: {
          health: pipeline.health,
          state: pipeline.state,
          lastModified: pipeline.last_modified,
          creatorUserName: pipeline.creator_user_name,
          clusterId: pipeline.cluster_id,
        },
        status: pipelineStatus,
      })
    }
  }

  // Summary
  const byType: Record<string, number> = {}
  for (const node of nodes) {
    byType[node.type] = (byType[node.type] || 0) + 1
  }

  return {
    nodes,
    edges,
    generatedAt: new Date().toISOString(),
    summary: {
      totalNodes: nodes.length,
      totalEdges: edges.length,
      byType,
    },
  }
}

function getTableStatus(table: TableInfo): ArchNode['status'] {
  if (!table.owner) return 'warning'
  if (table.table_type === 'EXTERNAL' && !table.storage_location) return 'error'
  return 'healthy'
}

function getJobStatus(job: JobInfo): ArchNode['status'] {
  if (job.tasks && job.tasks.length > 0) return 'healthy'
  if (!job.schedule) return 'warning'
  return 'info'
}

function getPipelineStatus(pipeline: PipelineStatus): ArchNode['status'] {
  if (pipeline.health === 'UNHEALTHY' || pipeline.state === 'FAILED') return 'error'
  if (pipeline.health === 'DEGRADED' || pipeline.state === 'STOPPING') return 'warning'
  return 'healthy'
}

function extractTableReference(task: {
  task_key: string
  description?: string
  spark_python_task?: { python_file?: string }
  notebook_task?: { notebook_path?: string }
  sql_task?: { file?: { path?: string }; query?: { query_text?: string } }
}): string | null {
  // Look for table-like names in task metadata
  const allText = [
    task.task_key,
    task.description,
    task.spark_python_task?.python_file,
    task.notebook_task?.notebook_path,
    task.sql_task?.file?.path,
    task.sql_task?.query?.query_text,
  ]
    .filter(Boolean)
    .join(' ')

  // Match patterns like catalog.schema.table or schema.table
  const tablePattern = /\b([a-zA-Z_][a-zA-Z0-9_]*\.) {1,2}[a-zA-Z_][a-zA-Z0-9_]*\b/g
  const matches = allText.match(tablePattern)

  if (matches && matches.length > 0) {
    return matches[0].trim()
  }

  return null
}
