import { AppShell } from '@/components/layout/app-shell'
import { DatabricksWorkbench } from '@/components/studio/databricks-workbench'
import { UnityCatalogBrowser } from '@/components/studio/unity-catalog-browser'
import { JobsAndPipelinesMonitor } from '@/components/studio/jobs-pipelines-monitor'
import { McpServerManager } from '@/components/studio/mcp-server-manager'

export default function DatabricksStudioPage() {
  return (
    <AppShell
      title="Databricks Studio"
      description="ai_extract, SQL Warehouse, Unity Catalog, Jobs, Pipelines e MCP stdio servers"
    >
      <div className="mx-auto max-w-[1600px] space-y-4 p-4 lg:p-6">
        <DatabricksWorkbench />
        <UnityCatalogBrowser />
        <JobsAndPipelinesMonitor />
        <McpServerManager />
      </div>
    </AppShell>
  )
}
