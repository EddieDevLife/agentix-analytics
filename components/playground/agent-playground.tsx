'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type React from 'react'
import Editor from '@monaco-editor/react'
import {
  addEdge,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import {
  Bot,
  Copy,
  Download,
  FileJson,
  GitBranch,
  Loader2,
  Play,
  Plus,
  PlugZap,
  RefreshCw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import type {
  AgentDefinition,
  AgentWorkflow,
  McpServerConfig,
  McpToolDefinition,
} from '@/lib/agentix/types'
import { buildHiveRunRequest, validateWorkflow } from '@/lib/agentix/workflow'

const storageKey = 'agentix.analytics.playground.workflow.v1'

const seedWorkflow: AgentWorkflow = {
  id: 'workflow-data-product-review',
  name: 'Data Product Review Squad',
  agents: [
    {
      id: 'architect',
      humanName: 'Will',
      role: 'Arquiteto de Solucoes',
      goal: 'Desenhar a arquitetura do produto de dados e seus contratos.',
      prompt: 'Analise a demanda, desenhe a arquitetura e liste criterios de aceite tecnicos.',
      tools: ['mcp:mock-governance:lookup_owner'],
      dependsOn: [],
    },
    {
      id: 'data_auditor',
      humanName: 'Lena',
      role: 'Auditora de Linhagem',
      goal: 'Validar SQL, linhagem, contratos e impacto em downstream.',
      prompt: 'Use lineage e catalogo para identificar riscos, tabelas criticas e recomendacoes.',
      tools: ['validate_sql_lineage', 'databricks_ai_extract_preview', 'mcp:mock-data-platform:run_quality_check'],
      dependsOn: ['architect'],
    },
    {
      id: 'reviewer',
      humanName: 'Higgor',
      role: 'Revisor Tecnico',
      goal: 'Emitir parecer final com bloqueios, evidencias e proximas acoes.',
      prompt: 'Consolide achados dos agentes anteriores e gere um parecer objetivo.',
      tools: [],
      dependsOn: ['data_auditor'],
    },
  ],
  edges: [
    { id: 'architect-data_auditor', from: 'architect', to: 'data_auditor' },
    { id: 'data_auditor-reviewer', from: 'data_auditor', to: 'reviewer' },
  ],
  mcpServers: [
    { id: 'mock-data-platform', name: 'Mock Data Platform', transport: 'mock', enabled: true },
    { id: 'mock-governance', name: 'Mock Governance Catalog', transport: 'mock', enabled: true },
  ],
}

const internalTools = [
  {
    id: 'validate_sql_lineage',
    name: 'validate_sql_lineage',
    description: 'Valida queries SQL usando o Data Lineage AI.',
  },
  {
    id: 'run_pytest',
    name: 'run_pytest',
    description: 'Executa a suite Pytest do artefato gerado.',
  },
  {
    id: 'inspect_git_repository',
    name: 'inspect_git_repository',
    description: 'Inspeciona estado Git e prepara entrega.',
  },
  {
    id: 'databricks_ai_extract_preview',
    name: 'databricks_ai_extract_preview',
    description: 'Gera e valida SQL ai_extract para Databricks em modo seguro.',
  },
  {
    id: 'databricks_sql_preview',
    name: 'databricks_sql_preview',
    description: 'Executa preview read-only em Databricks SQL Warehouse quando confirmado.',
  },
  {
    id: 'databricks:ai_extract',
    name: 'databricks_ai_extract',
    description: 'Extrai informacoes estruturadas de texto usando ai_extract do Databricks.',
  },
  {
    id: 'databricks:sql_preview',
    name: 'databricks_sql_preview',
    description: 'Executa SQL read-only no Databricks SQL Warehouse.',
  },
  {
    id: 'databricks:unity_catalog_list',
    name: 'databricks_unity_catalog_list',
    description: 'Lista catalogos, schemas, tabelas e volumes do Unity Catalog.',
  },
  {
    id: 'databricks:unity_catalog_details',
    name: 'databricks_unity_catalog_details',
    description: 'Obtem detalhes de uma tabela do Unity Catalog.',
  },
  {
    id: 'databricks:job_list',
    name: 'databricks_job_list',
    description: 'Lista jobs e runs do Databricks.',
  },
  {
    id: 'databricks:job_run',
    name: 'databricks_job_run',
    description: 'Executa um job do Databricks agora (exige confirmacao).',
  },
  {
    id: 'databricks:pipeline_list',
    name: 'databricks_pipeline_list',
    description: 'Lista pipelines Delta Live Tables.',
  },
  {
    id: 'databricks:pipeline_start',
    name: 'databricks_pipeline_start',
    description: 'Inicia um pipeline DLT (exige confirmacao).',
  },
  {
    id: 'databricks:pipeline_stop',
    name: 'databricks_pipeline_stop',
    description: 'Para um pipeline DLT em execucao (exige confirmacao).',
  },
]

export function AgentPlayground() {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [workflow, setWorkflow] = useState<AgentWorkflow>(seedWorkflow)
  const [selectedAgentId, setSelectedAgentId] = useState(seedWorkflow.agents[0]?.id || '')
  const [runInput, setRunInput] = useState('Revisar o pipeline SQL e preparar um plano seguro de entrega.')
  const [mcpServers, setMcpServers] = useState<McpServerConfig[]>([])
  const [mcpTools, setMcpTools] = useState<McpToolDefinition[]>([])
  const [serverDraft, setServerDraft] = useState<McpServerConfig>({
    id: '',
    name: '',
    transport: 'mock',
    enabled: true,
  })
  const [loadingTools, setLoadingTools] = useState(false)
  const [validatingHive, setValidatingHive] = useState(false)
  const [hivePreview, setHivePreview] = useState<Record<string, unknown> | null>(null)
  const [executingHive, setExecutingHive] = useState(false)
  const [hiveExecuteResult, setHiveExecuteResult] = useState<Record<string, unknown> | null>(null)
  const [mcpInvokeInput, setMcpInvokeInput] = useState('{\n  "table": "analytics.orders"\n}')
  const [mcpInvokeResult, setMcpInvokeResult] = useState<Record<string, unknown> | null>(null)
  const [invokingMcp, setInvokingMcp] = useState(false)

  useEffect(() => {
    const stored = window.localStorage.getItem(storageKey)
    if (!stored) return
    try {
      const parsed = JSON.parse(stored) as AgentWorkflow
      setWorkflow(parsed)
      setSelectedAgentId(parsed.agents[0]?.id || '')
    } catch {
      window.localStorage.removeItem(storageKey)
    }
  }, [])

  useEffect(() => {
    window.localStorage.setItem(storageKey, JSON.stringify(workflow))
  }, [workflow])

  const loadMcp = useCallback(async () => {
    setLoadingTools(true)
    try {
      const [serversResponse, toolsResponse] = await Promise.all([
        fetch('/api/mcp/servers'),
        fetch('/api/mcp/tools'),
      ])
      const serversData = await serversResponse.json()
      const toolsData = await toolsResponse.json()
      const servers = Array.isArray(serversData.servers) ? serversData.servers : []
      const grouped = Array.isArray(toolsData.servers) ? toolsData.servers : []
      const tools = grouped.flatMap((item: { tools?: McpToolDefinition[] }) => item.tools || [])
      setMcpServers(servers)
      setMcpTools(tools)
      setWorkflow((current) => ({ ...current, mcpServers: servers }))
    } finally {
      setLoadingTools(false)
    }
  }, [])

  useEffect(() => {
    loadMcp()
  }, [loadMcp])

  const validation = useMemo(() => validateWorkflow(workflow), [workflow])
  const hivePayload = useMemo(
    () => buildHiveRunRequest(workflow, runInput, 'preview'),
    [workflow, runInput],
  )

  const selectedAgent = workflow.agents.find((agent) => agent.id === selectedAgentId) || workflow.agents[0]
  const selectedMcpTool = useMemo(() => {
    const toolId = selectedAgent?.tools.find((id) => id.startsWith('mcp:'))
    return mcpTools.find((tool) => tool.id === toolId)
  }, [mcpTools, selectedAgent?.tools])

  const nodes = useMemo<Node[]>(() => workflow.agents.map((agent, index) => ({
    id: agent.id,
    type: 'default',
    position: { x: (index % 3) * 280, y: Math.floor(index / 3) * 170 },
    data: {
      label: (
        <div className="min-w-44">
          <div className="mb-1 flex items-center gap-2 text-sm font-semibold">
            <Bot className="h-4 w-4 text-primary" />
            {agent.humanName}
          </div>
          <div className="text-xs text-muted-foreground">{agent.role}</div>
          {agent.tools.length > 0 && (
            <div className="mt-2 text-[10px] text-muted-foreground">{agent.tools.length} tool(s)</div>
          )}
        </div>
      ),
    },
  })), [workflow.agents])

  const edges = useMemo<Edge[]>(() => workflow.edges.map((edge) => ({
    id: edge.id,
    source: edge.from,
    target: edge.to,
    animated: true,
  })), [workflow.edges])

  const [flowNodes, setNodes, onNodesChange] = useNodesState(nodes)
  const [flowEdges, setEdges, onEdgesChange] = useEdgesState(edges)

  useEffect(() => {
    setNodes(nodes)
    setEdges(edges)
  }, [edges, nodes, setEdges, setNodes])

  const updateAgent = useCallback((agentId: string, updates: Partial<AgentDefinition>) => {
    setWorkflow((current) => ({
      ...current,
      agents: current.agents.map((agent) => agent.id === agentId ? { ...agent, ...updates } : agent),
    }))
  }, [])

  const addAgent = useCallback(() => {
    const id = `agent_${Date.now()}`
    const agent: AgentDefinition = {
      id,
      humanName: 'Novo Agente',
      role: 'Especialista',
      goal: 'Defina o objetivo deste agente.',
      prompt: 'Descreva a missao, contexto, entrada esperada e formato de saida.',
      tools: [],
      dependsOn: [],
    }
    setWorkflow((current) => ({ ...current, agents: [...current.agents, agent] }))
    setSelectedAgentId(id)
  }, [])

  const duplicateAgent = useCallback(() => {
    if (!selectedAgent) return
    const id = `${selectedAgent.id}_copy_${Date.now()}`
    const agent: AgentDefinition = {
      ...selectedAgent,
      id,
      humanName: `${selectedAgent.humanName} Copy`,
      dependsOn: [],
    }
    setWorkflow((current) => ({ ...current, agents: [...current.agents, agent] }))
    setSelectedAgentId(id)
  }, [selectedAgent])

  const deleteAgent = useCallback(() => {
    if (!selectedAgent) return
    setWorkflow((current) => {
      const agents = current.agents.filter((agent) => agent.id !== selectedAgent.id)
      const edges = current.edges.filter(
        (edge) => edge.from !== selectedAgent.id && edge.to !== selectedAgent.id,
      )
      return {
        ...current,
        agents: agents.map((agent) => ({
          ...agent,
          dependsOn: agent.dependsOn.filter((dependency) => dependency !== selectedAgent.id),
        })),
        edges,
      }
    })
    setSelectedAgentId((current) => {
      const nextAgent = workflow.agents.find((agent) => agent.id !== selectedAgent.id)
      return current === selectedAgent.id ? nextAgent?.id || '' : current
    })
  }, [selectedAgent, workflow.agents])

  const onConnect = useCallback((connection: Connection) => {
    if (!connection.source || !connection.target) return
    const id = `${connection.source}-${connection.target}`
    setEdges((eds) => addEdge({ ...connection, id, animated: true }, eds))
    setWorkflow((current) => {
      if (current.edges.some((edge) => edge.id === id)) return current
      return {
        ...current,
        edges: [...current.edges, { id, from: connection.source!, to: connection.target! }],
        agents: current.agents.map((agent) => (
          agent.id === connection.target && !agent.dependsOn.includes(connection.source!)
            ? { ...agent, dependsOn: [...agent.dependsOn, connection.source!] }
            : agent
        )),
      }
    })
  }, [setEdges])

  const deleteWorkflowEdge = useCallback((edgeId: string) => {
    setEdges((current) => current.filter((edge) => edge.id !== edgeId))
    setWorkflow((current) => {
      const edge = current.edges.find((item) => item.id === edgeId)
      return {
        ...current,
        edges: current.edges.filter((item) => item.id !== edgeId),
        agents: edge
          ? current.agents.map((agent) => (
            agent.id === edge.to
              ? { ...agent, dependsOn: agent.dependsOn.filter((dependency) => dependency !== edge.from) }
              : agent
          ))
          : current.agents,
      }
    })
  }, [setEdges])

  const toggleTool = useCallback((toolId: string) => {
    if (!selectedAgent) return
    const tools = selectedAgent.tools.includes(toolId)
      ? selectedAgent.tools.filter((id) => id !== toolId)
      : [...selectedAgent.tools, toolId]
    updateAgent(selectedAgent.id, { tools })
  }, [selectedAgent, updateAgent])

  const exportWorkflow = useCallback(() => {
    const blob = new Blob([JSON.stringify(workflow, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${workflow.id || 'agentix-workflow'}.json`
    link.click()
    URL.revokeObjectURL(url)
  }, [workflow])

  const importWorkflow = useCallback((file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AgentWorkflow
        setWorkflow(parsed)
        setSelectedAgentId(parsed.agents[0]?.id || '')
      } catch {
        // Keep current workflow when import is invalid.
      }
    }
    reader.readAsText(file)
  }, [])

  const saveMcpServer = useCallback(async () => {
    if (!serverDraft.name.trim()) return
    const response = await fetch('/api/mcp/servers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(serverDraft),
    })
    if (response.ok) {
      setServerDraft({ id: '', name: '', transport: 'mock', enabled: true })
      await loadMcp()
    }
  }, [loadMcp, serverDraft])

  const validateInHive = useCallback(async () => {
    setValidatingHive(true)
    setHivePreview(null)

    try {
      const response = await fetch('/api/hive/playground-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(hivePayload),
      })
      const data = await response.json().catch(() => ({}))
      setHivePreview({
        httpStatus: response.status,
        ...data,
      })
    } catch (error) {
      setHivePreview({
        valid: false,
        source: 'browser',
        errors: [error instanceof Error ? error.message : 'Falha ao validar no Hive.'],
      })
    } finally {
      setValidatingHive(false)
    }
  }, [hivePayload])

  const executeInHive = useCallback(async () => {
    setExecutingHive(true)
    setHiveExecuteResult(null)

    const executePayload = { ...hivePayload, mode: 'execute' as const }

    try {
      const response = await fetch('/api/hive/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(executePayload),
      })
      const data = await response.json().catch(() => ({}))
      setHiveExecuteResult({
        httpStatus: response.status,
        executed: data.executed,
        ...data,
      })
    } catch (error) {
      setHiveExecuteResult({
        valid: false,
        executed: false,
        source: 'browser',
        errors: [error instanceof Error ? error.message : 'Falha ao executar no Hive.'],
      })
    } finally {
      setExecutingHive(false)
    }
  }, [hivePayload])

  const invokeSelectedMcpTool = useCallback(async () => {
    if (!selectedMcpTool) return

    setInvokingMcp(true)
    setMcpInvokeResult(null)
    try {
      const parsedInput = JSON.parse(mcpInvokeInput || '{}') as Record<string, unknown>
      const response = await fetch('/api/mcp/invoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serverId: selectedMcpTool.serverId,
          toolId: selectedMcpTool.id,
          input: parsedInput,
          confirmed: true,
        }),
      })
      const data = await response.json().catch(() => ({}))
      setMcpInvokeResult({
        httpStatus: response.status,
        ...data,
      })
    } catch (error) {
      setMcpInvokeResult({
        ok: false,
        source: 'browser',
        error: error instanceof Error ? error.message : 'Payload JSON invalido.',
      })
    } finally {
      setInvokingMcp(false)
    }
  }, [mcpInvokeInput, selectedMcpTool])

  return (
    <div className="grid h-[calc(100vh-4rem)] grid-cols-1 overflow-hidden xl:grid-cols-[minmax(0,1fr)_420px]">
      <section className="flex min-h-0 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card/30 px-4 py-3">
          <div>
            <div className="flex items-center gap-2">
              <Input
                value={workflow.name}
                onChange={(event) => setWorkflow((current) => ({ ...current, name: event.target.value }))}
                className="h-9 w-72 font-medium"
              />
              <Badge variant={validation.valid ? 'secondary' : 'destructive'}>
                {validation.valid ? 'valido' : `${validation.errors.length} erro(s)`}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Canvas generico para squads, prompts, dependencias e MCP tools.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={addAgent}>
              <Plus className="h-4 w-4" />
              Agente
            </Button>
            <Button variant="outline" size="sm" onClick={duplicateAgent} disabled={!selectedAgent}>
              <Copy className="h-4 w-4" />
              Duplicar
            </Button>
            <Button variant="outline" size="sm" onClick={deleteAgent} disabled={!selectedAgent}>
              <Trash2 className="h-4 w-4" />
              Remover
            </Button>
            <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
              <Upload className="h-4 w-4" />
              Importar
            </Button>
            <Button variant="outline" size="sm" onClick={exportWorkflow}>
              <Download className="h-4 w-4" />
              Exportar
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) importWorkflow(file)
                event.target.value = ''
              }}
            />
          </div>
        </div>

        <div className="min-h-0 flex-1">
          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={(_, node) => setSelectedAgentId(node.id)}
            onEdgesDelete={(deletedEdges) => {
              deletedEdges.forEach((edge) => deleteWorkflowEdge(edge.id))
            }}
            fitView
            fitViewOptions={{ padding: 0.25 }}
            proOptions={{ hideAttribution: true }}
            className="bg-background"
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="var(--border)" />
            <Controls className="!bg-card !border-border [&>button]:!bg-card [&>button]:!text-foreground" />
            <MiniMap className="!bg-card !border-border" maskColor="rgba(0, 0, 0, 0.7)" />
          </ReactFlow>
        </div>
      </section>

      <aside className="min-h-0 border-l border-border bg-card/25">
        <ScrollArea className="h-full">
          <div className="space-y-5 p-4">
            {selectedAgent && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bot className="h-4 w-4 text-primary" />
                    <h2 className="text-sm font-semibold">Agente selecionado</h2>
                  </div>
                  <Badge variant="outline">{selectedAgent.id}</Badge>
                </div>

                <Field label="Nome">
                  <Input
                    value={selectedAgent.humanName}
                    onChange={(event) => updateAgent(selectedAgent.id, { humanName: event.target.value })}
                  />
                </Field>
                <Field label="Papel">
                  <Input
                    value={selectedAgent.role}
                    onChange={(event) => updateAgent(selectedAgent.id, { role: event.target.value })}
                  />
                </Field>
                <Field label="Objetivo">
                  <Textarea
                    value={selectedAgent.goal}
                    onChange={(event) => updateAgent(selectedAgent.id, { goal: event.target.value })}
                    className="min-h-20"
                  />
                </Field>
                <Field label="Prompt">
                  <div className="h-56 overflow-hidden rounded-lg border border-border bg-[#0a0a0a]">
                    <Editor
                      height="100%"
                      defaultLanguage="markdown"
                      theme="vs-dark"
                      value={selectedAgent.prompt}
                      onChange={(value) => updateAgent(selectedAgent.id, { prompt: value || '' })}
                      options={{
                        minimap: { enabled: false },
                        fontSize: 13,
                        wordWrap: 'on',
                        scrollBeyondLastLine: false,
                        automaticLayout: true,
                      }}
                    />
                  </div>
                </Field>
              </section>
            )}

            <Separator />

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <PlugZap className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-semibold">Tools</h2>
                </div>
                <Button variant="ghost" size="sm" onClick={loadMcp} disabled={loadingTools}>
                  {loadingTools ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                </Button>
              </div>

              <div className="space-y-2">
                {[...internalTools, ...mcpTools].map((tool) => (
                  <label
                    key={tool.id}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-background/50 p-3',
                      selectedAgent?.tools.includes(tool.id) && 'border-primary/60 bg-primary/10',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(selectedAgent?.tools.includes(tool.id))}
                      onChange={() => toggleTool(tool.id)}
                      className="mt-1"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{tool.name}</span>
                      <span className="block text-xs text-muted-foreground">{tool.description}</span>
                      {'serverId' in tool && (
                        <Badge variant="outline" className="mt-2">
                          {String((tool as McpToolDefinition).serverId)}
                        </Badge>
                      )}
                    </span>
                  </label>
                ))}
              </div>

              <div className="rounded-lg border border-border bg-background/50 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium">
                      {selectedMcpTool ? selectedMcpTool.name : 'Nenhuma MCP tool selecionada'}
                    </div>
                    <div className="text-[11px] text-muted-foreground">Invocacao exige confirmacao explicita.</div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={invokeSelectedMcpTool}
                    disabled={!selectedMcpTool || invokingMcp}
                  >
                    {invokingMcp ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                    Invocar
                  </Button>
                </div>
                <Textarea
                  value={mcpInvokeInput}
                  onChange={(event) => setMcpInvokeInput(event.target.value)}
                  className="min-h-24 font-mono text-xs"
                />
                {mcpInvokeResult && (
                  <pre className="mt-2 max-h-48 overflow-auto rounded-md border border-border bg-[#0a0a0a] p-2 text-xs text-muted-foreground">
                    {JSON.stringify(mcpInvokeResult, null, 2)}
                  </pre>
                )}
              </div>
            </section>

            <Separator />

            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <PlugZap className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold">MCP Registry</h2>
              </div>
              <div className="grid gap-2">
                <Input
                  placeholder="Nome do servidor MCP"
                  value={serverDraft.name}
                  onChange={(event) => setServerDraft((current) => ({ ...current, name: event.target.value }))}
                />
                <Input
                  placeholder="Endpoint HTTP opcional"
                  value={serverDraft.endpoint || ''}
                  onChange={(event) => setServerDraft((current) => ({ ...current, endpoint: event.target.value }))}
                />
                <Input
                  placeholder="Env var do token opcional"
                  value={serverDraft.credentialEnvVar || ''}
                  onChange={(event) => setServerDraft((current) => ({
                    ...current,
                    credentialEnvVar: event.target.value,
                  }))}
                />
                <div className="flex items-center justify-between rounded-md border border-border px-3 py-2">
                  <Label className="text-xs text-muted-foreground">Mock server</Label>
                  <Switch
                    checked={serverDraft.transport === 'mock'}
                    onCheckedChange={(checked) => setServerDraft((current) => ({ ...current, transport: checked ? 'mock' : 'http' }))}
                  />
                </div>
                <Button size="sm" onClick={saveMcpServer}>
                  <Plus className="h-4 w-4" />
                  Registrar MCP
                </Button>
              </div>
              <div className="space-y-2">
                {mcpServers.map((server) => (
                  <div key={server.id} className="rounded-md border border-border bg-background/50 p-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{server.name}</span>
                      <Badge variant={server.enabled ? 'secondary' : 'outline'}>{server.transport}</Badge>
                    </div>
                    <p className="mt-1 text-muted-foreground">{server.id}</p>
                    {server.credentialEnvVar && (
                      <p className="mt-1 text-muted-foreground">token: {server.credentialEnvVar}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>

            <Separator />

            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold">Conexoes</h2>
              </div>
              {workflow.edges.length > 0 ? (
                <div className="space-y-2">
                  {workflow.edges.map((edge) => (
                    <div
                      key={edge.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-border bg-background/50 p-2 text-xs"
                    >
                      <span className="truncate text-muted-foreground">
                        {edge.from} -&gt; {edge.to}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => deleteWorkflowEdge(edge.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-md border border-border bg-background/50 p-3 text-xs text-muted-foreground">
                  Conecte agentes no canvas para definir dependencias visuais.
                </div>
              )}
            </section>

            <Separator />

            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-semibold">Preview/Execute Hive</h2>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={validateInHive}
                    disabled={validatingHive}
                  >
                    {validatingHive ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4" />
                    )}
                    Validar
                  </Button>
                  <Button
                    size="sm"
                    onClick={executeInHive}
                    disabled={executingHive || !validation.valid}
                  >
                    {executingHive ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    Executar
                  </Button>
                </div>
              </div>
              <Textarea
                value={runInput}
                onChange={(event) => setRunInput(event.target.value)}
                className="min-h-20"
              />
              <div className="space-y-2">
                {validation.errors.map((error) => (
                  <div key={error} className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">
                    {error}
                  </div>
                ))}
                {validation.warnings.map((warning) => (
                  <div key={warning} className="rounded-md border border-border bg-muted/40 p-2 text-xs text-muted-foreground">
                    {warning}
                  </div>
                ))}
              </div>
              <div className="rounded-lg border border-border bg-[#0a0a0a] p-3">
                <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
                  <FileJson className="h-3.5 w-3.5" />
                  HiveRunRequest
                </div>
                <pre className="max-h-80 overflow-auto text-xs text-muted-foreground">
                  {JSON.stringify({
                    ...hivePayload,
                    validation,
                  }, null, 2)}
                </pre>
              </div>
              {hivePreview && (
                <div className="rounded-lg border border-border bg-background/70 p-3">
                  <div className="mb-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>Resposta do Hive (Preview)</span>
                    <Badge variant={hivePreview.valid ? 'secondary' : 'destructive'}>
                      {String(hivePreview.source || 'preview')}
                    </Badge>
                  </div>
                  <pre className="max-h-72 overflow-auto text-xs text-muted-foreground">
                    {JSON.stringify(hivePreview, null, 2)}
                  </pre>
                </div>
              )}
              {hiveExecuteResult && (
                <div className="rounded-lg border border-border bg-background/70 p-3">
                  <div className="mb-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>Resposta do Hive (Execute)</span>
                    <Badge variant={hiveExecuteResult.executed ? 'secondary' : 'destructive'}>
                      {hiveExecuteResult.executed ? 'executed' : 'failed'}
                    </Badge>
                  </div>
                  <pre className="max-h-96 overflow-auto text-xs text-muted-foreground">
                    {JSON.stringify(hiveExecuteResult, null, 2)}
                  </pre>
                </div>
              )}
            </section>
          </div>
        </ScrollArea>
      </aside>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  )
}
