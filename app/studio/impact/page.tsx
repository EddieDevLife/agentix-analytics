import { StudioModulePage, moduleIcons } from '@/components/studio/studio-module-page'

export default function ImpactPage() {
  return (
    <StudioModulePage
      title="Impact Analysis"
      description="Mapeie blast radius, tabelas criticas, relacionamentos e dependencias downstream a partir da linhagem."
      status="v1 operacional"
      icon={moduleIcons.impact}
      metrics={[
        { label: 'Unidade', value: 'Tabela' },
        { label: 'Granularidade', value: 'Coluna' },
        { label: 'Sinal', value: 'Risco' },
        { label: 'Handoff', value: 'Hive' },
      ]}
      workflow={[
        'Gerar o grafo de linhagem para entender origem, destino e intermediarios.',
        'Priorizar tabelas destino e nos com alto numero de colunas ou transformacoes.',
        'Usar relacionamentos para estimar impacto em consumidores downstream.',
        'Exportar recomendacoes para revisao de pipeline ou workflow de agentes.',
      ]}
      checks={[
        'O modulo deve apontar tabelas criticas sem exigir schema novo obrigatório.',
        'Relacionamentos diretos, joins, filtros e agregacoes devem continuar distinguiveis.',
        'O engenheiro deve conseguir voltar ao grafo para inspecionar a causa do impacto.',
        'O resultado deve ser utilizavel como contexto para agentes no Playground.',
      ]}
    />
  )
}
