import { StudioModulePage, moduleIcons } from '@/components/studio/studio-module-page'

export default function ContractHealthPage() {
  return (
    <StudioModulePage
      title="SQL Contract Health"
      description="Avalie risco, severidade e quebras potenciais de contrato antes de promover queries e pipelines."
      status="v1 operacional"
      icon={moduleIcons.contract}
      metrics={[
        { label: 'Risco alvo', value: '< 25%' },
        { label: 'Severidades', value: '4 niveis' },
        { label: 'Fonte', value: 'Lineage' },
        { label: 'Bloqueios', value: 'Explícitos' },
      ]}
      workflow={[
        'Executar a analise no Lineage Analyzer com parser local ou IA.',
        'Identificar tabelas destino, joins, filtros e transformacoes agregadas.',
        'Classificar severidade com base em risco, tabelas criticas e quantidade de transformacoes.',
        'Registrar recomendacoes para revisao humana ou handoff ao Hive.',
      ]}
      checks={[
        'Toda tabela destino deve ter owner ou caminho de revisao definido.',
        'Transformacoes agregadas e filtros que alteram metricas devem aparecer no resumo.',
        'Risco alto ou critico deve gerar uma acao recomendada antes de deploy.',
        'A resposta continua compativel com consumidores antigos do schema Lineage.',
      ]}
    />
  )
}
