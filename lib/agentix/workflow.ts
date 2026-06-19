import type { AgentWorkflow, HiveRunRequest, WorkflowValidation } from './types'
import { AGENTIX_CONTRACT_VERSION } from './contracts'

export function validateWorkflow(workflow: AgentWorkflow): WorkflowValidation {
  const errors: string[] = []
  const warnings: string[] = []
  const agentIds = new Set(workflow.agents.map((agent) => agent.id))

  if (!workflow.name.trim()) errors.push('Workflow sem nome.')
  if (workflow.agents.length === 0) errors.push('Adicione pelo menos um agente.')

  for (const agent of workflow.agents) {
    if (!agent.humanName.trim()) errors.push(`Agente ${agent.id} sem nome humano.`)
    if (!agent.role.trim()) errors.push(`Agente ${agent.humanName || agent.id} sem papel.`)
    if (!agent.goal.trim()) errors.push(`Agente ${agent.humanName || agent.id} sem objetivo.`)
    if (!agent.prompt.trim()) warnings.push(`Agente ${agent.humanName || agent.id} ainda nao tem prompt.`)

    for (const dependency of agent.dependsOn) {
      if (!agentIds.has(dependency)) {
        errors.push(`Dependencia invalida em ${agent.humanName || agent.id}: ${dependency}.`)
      }
    }
  }

  for (const edge of workflow.edges) {
    if (!agentIds.has(edge.from) || !agentIds.has(edge.to)) {
      errors.push(`Conexao invalida no workflow: ${edge.from} -> ${edge.to}.`)
    }
  }

  const executionOrder = sortAgents(workflow)
  if (executionOrder.length !== workflow.agents.length && workflow.agents.length > 0) {
    errors.push('O workflow possui ciclo de dependencias.')
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    executionOrder,
  }
}

export function buildHiveRunRequest(
  workflow: AgentWorkflow,
  input: string,
  mode: HiveRunRequest['mode'] = 'preview',
): HiveRunRequest {
  return {
    schemaVersion: AGENTIX_CONTRACT_VERSION,
    workflow,
    input,
    mode,
    workflowId: workflow.id,
  }
}

function sortAgents(workflow: AgentWorkflow): string[] {
  const byId = new Map(workflow.agents.map((agent) => [agent.id, agent]))
  const incoming = new Map<string, Set<string>>()
  const outgoing = new Map<string, Set<string>>()

  for (const agent of workflow.agents) {
    incoming.set(agent.id, new Set(agent.dependsOn))
    outgoing.set(agent.id, new Set())
  }

  for (const edge of workflow.edges) {
    if (!byId.has(edge.from) || !byId.has(edge.to)) continue
    incoming.get(edge.to)?.add(edge.from)
    outgoing.get(edge.from)?.add(edge.to)
  }

  for (const agent of workflow.agents) {
    for (const dependency of agent.dependsOn) {
      outgoing.get(dependency)?.add(agent.id)
    }
  }

  const ready = workflow.agents
    .filter((agent) => (incoming.get(agent.id)?.size || 0) === 0)
    .map((agent) => agent.id)
  const result: string[] = []

  while (ready.length > 0) {
    const current = ready.shift()!
    result.push(current)

    for (const next of outgoing.get(current) || []) {
      const deps = incoming.get(next)
      deps?.delete(current)
      if (deps && deps.size === 0) ready.push(next)
    }
  }

  return result
}
