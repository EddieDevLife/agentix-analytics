import { StudioModulePage, moduleIcons } from '@/components/studio/studio-module-page'

export default function DataQualityPage() {
  return (
    <StudioModulePage
      title="Data Quality Checklist"
      description="Checklist pratico para validar completude, consistencia, filtros e agregacoes antes do handoff."
      status="v1 operacional"
      icon={moduleIcons.quality}
      metrics={[
        { label: 'Checks', value: '4 grupos' },
        { label: 'Modo', value: 'Manual+' },
        { label: 'Fonte', value: 'Lineage' },
        { label: 'Saida', value: 'Acoes' },
      ]}
      workflow={[
        'Confirmar fontes e destinos identificados pela linhagem.',
        'Revisar filtros e joins que reduzem ou duplicam registros.',
        'Verificar agregacoes e casts que mudam semantica de metricas.',
        'Registrar pendencias antes de executar agentes de revisao.',
      ]}
      checks={[
        'Toda query com destino deve indicar fontes e transformacoes principais.',
        'Filtros temporais e joins devem ser revisados quando afetarem metricas.',
        'Agregacoes precisam ter justificativa ou regra de negocio associada.',
        'Pendencias devem virar recomendacoes acionaveis no Studio.',
      ]}
    />
  )
}
