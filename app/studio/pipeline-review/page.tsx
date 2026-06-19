import { StudioModulePage, moduleIcons } from '@/components/studio/studio-module-page'

export default function PipelineReviewPage() {
  return (
    <StudioModulePage
      title="Pipeline Review"
      description="Consolide evidencias de linhagem, risco e qualidade em um parecer de promocao de pipeline."
      status="v1 operacional"
      icon={moduleIcons.pipeline}
      metrics={[
        { label: 'Entrada', value: 'SQL' },
        { label: 'Saida', value: 'Parecer' },
        { label: 'Destino', value: 'Hive' },
        { label: 'Monitor', value: 'Pulse' },
      ]}
      workflow={[
        'Analisar SQL e validar a resposta de linhagem.',
        'Reunir riscos de contrato, impacto e checklist de qualidade.',
        'Gerar recomendacoes para aprovar, revisar ou bloquear a entrega.',
        'Enviar o contexto para o Hive quando o workflow de agentes estiver pronto.',
      ]}
      checks={[
        'O parecer deve conter status claro, evidencias e proximas acoes.',
        'Falhas bloqueantes devem ser separadas de recomendacoes informativas.',
        'O payload precisa preservar rastreabilidade para Pulse/MAGEN no futuro.',
        'A revisao deve ser reproduzivel a partir da query e do workflow usado.',
      ]}
    />
  )
}
