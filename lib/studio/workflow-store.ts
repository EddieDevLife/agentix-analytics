import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { AgentWorkflow } from '@/lib/agentix/types'

export type WorkflowPersisted = {
  id: string
  name: string
  createdAt: string
  updatedAt: string
  workflow: AgentWorkflow
  tags: string[]
  notes?: string
  runCount: number
  lastRunAt?: string
  lastRunMode?: 'preview' | 'execute'
}

export type WorkflowListResponse = {
  workflows: WorkflowPersisted[]
  total: number
}

export type WorkflowCreateInput = {
  name: string
  workflow: AgentWorkflow
  tags?: string[]
  notes?: string
}

export type WorkflowUpdateInput = {
  name?: string
  workflow?: AgentWorkflow
  tags?: string[]
  notes?: string
}

const maxWorkflows = 200

export function createWorkflow(input: WorkflowCreateInput): WorkflowPersisted {
  const now = new Date().toISOString()
  const workflow: WorkflowPersisted = {
    id: slugify(`wf-${Date.now()}-${input.name}`),
    name: input.name.trim() || 'Untitled Workflow',
    createdAt: now,
    updatedAt: now,
    workflow: input.workflow,
    tags: Array.isArray(input.tags) ? input.tags : [],
    notes: input.notes?.trim() || undefined,
    runCount: 0,
  }

  const workflows = readWorkflows()
  workflows.unshift(workflow)
  writeWorkflows(workflows.slice(0, maxWorkflows))
  return workflow
}

export function getWorkflow(id: string): WorkflowPersisted | null {
  const workflows = readWorkflows()
  return workflows.find((wf) => wf.id === id) || null
}

export function updateWorkflow(id: string, input: WorkflowUpdateInput): WorkflowPersisted | null {
  const workflows = readWorkflows()
  const index = workflows.findIndex((wf) => wf.id === id)
  if (index < 0) return null

  const existing = workflows[index]
  const updated: WorkflowPersisted = {
    ...existing,
    updatedAt: new Date().toISOString(),
    name: input.name?.trim() ?? existing.name,
    workflow: input.workflow ?? existing.workflow,
    tags: input.tags !== undefined ? input.tags : existing.tags,
    notes: input.notes !== undefined ? input.notes?.trim() || undefined : existing.notes,
  }

  workflows[index] = updated
  writeWorkflows(workflows)
  return updated
}

export function deleteWorkflow(id: string): boolean {
  const workflows = readWorkflows()
  const filtered = workflows.filter((wf) => wf.id !== id)
  if (filtered.length === workflows.length) return false

  writeWorkflows(filtered)
  return true
}

export function listWorkflows(tags?: string[], limit = 50): WorkflowListResponse {
  let workflows = readWorkflows()

  if (tags && tags.length > 0) {
    workflows = workflows.filter((wf) =>
      tags.some((tag) => wf.tags.includes(tag)),
    )
  }

  const limited = workflows.slice(0, Math.max(1, Math.min(200, limit)))
  return { workflows: limited, total: workflows.length }
}

export function recordWorkflowRun(id: string, mode: 'preview' | 'execute'): WorkflowPersisted | null {
  const workflows = readWorkflows()
  const index = workflows.findIndex((wf) => wf.id === id)
  if (index < 0) return null

  const existing = workflows[index]
  const updated: WorkflowPersisted = {
    ...existing,
    updatedAt: new Date().toISOString(),
    runCount: existing.runCount + 1,
    lastRunAt: new Date().toISOString(),
    lastRunMode: mode,
  }

  workflows[index] = updated
  writeWorkflows(workflows)
  return updated
}

function workflowStorePath(): string {
  return join(process.cwd(), '.agentix', 'playground-workflows.json')
}

function readWorkflows(): WorkflowPersisted[] {
  const path = workflowStorePath()
  const data = readJson(path, [])
  if (!Array.isArray(data)) return []
  return data.filter(isWorkflowPersisted)
}

function writeWorkflows(workflows: WorkflowPersisted[]) {
  const path = workflowStorePath()
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(workflows, null, 2), 'utf-8')
}

function readJson(path: string, fallback: unknown): unknown {
  if (!existsSync(path)) return fallback
  try {
    return JSON.parse(readFileSync(path, 'utf-8'))
  } catch {
    return fallback
  }
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || `workflow-${Date.now()}`
}

function isWorkflowPersisted(value: unknown): value is WorkflowPersisted {
  if (!value || typeof value !== 'object') return false
  const record = value as Partial<WorkflowPersisted>
  return (
    typeof record.id === 'string' &&
    typeof record.name === 'string' &&
    typeof record.createdAt === 'string' &&
    typeof record.updatedAt === 'string' &&
    typeof record.workflow === 'object' &&
    record.workflow !== null &&
    typeof record.runCount === 'number'
  )
}
