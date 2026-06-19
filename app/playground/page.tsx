import { AppShell } from '@/components/layout/app-shell'
import { AgentPlayground } from '@/components/playground/agent-playground'

export default function PlaygroundPage() {
  return (
    <AppShell
      title="Agent Playground"
      description="Fabrica generica de agentes, prompts, workflows e MCP tools"
    >
      <AgentPlayground />
    </AppShell>
  )
}
