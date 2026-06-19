import { AppShell } from '@/components/layout/app-shell'
import { LineageWorkbench } from '@/components/studio/lineage-workbench'

export default function LineagePage() {
  return (
    <AppShell
      title="Lineage Analyzer"
      description="SQL lineage com contract health, impacto e pipeline review"
    >
      <LineageWorkbench />
    </AppShell>
  )
}
