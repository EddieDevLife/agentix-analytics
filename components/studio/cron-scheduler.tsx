'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Loader2,
  Clock,
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Timer,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'

type ScheduleConfig = {
  id: string
  name: string
  cronExpression: string
  enabled: boolean
  lastRunAt?: string
  lastRunResult?: {
    ok: boolean
    message?: string
    stats?: Record<string, unknown>
  }
  nextRunAt?: string
  createdAt: string
}

export function CronSchedulerView() {
  const [schedules, setSchedules] = useState<ScheduleConfig[]>([])
  const [loading, setLoading] = useState(true)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editCron, setEditCron] = useState('')
  const [triggering, setTriggering] = useState<string | null>(null)

  const loadSchedules = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/studio/schedules')
      const data = await response.json()
      if (data.ok) setSchedules(data.schedules)
    } catch {
      // Silently fail
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSchedules()
  }, [loadSchedules])

  const toggleEnabled = useCallback(async (id: string, currentEnabled: boolean) => {
    try {
      const response = await fetch('/api/studio/schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, enabled: !currentEnabled }),
      })
      const data = await response.json()
      if (data.ok) {
        await loadSchedules()
      }
    } catch {
      // Silently fail
    }
  }, [loadSchedules])

  const saveCron = useCallback(async (id: string) => {
    try {
      const response = await fetch('/api/studio/schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, cronExpression: editCron }),
      })
      const data = await response.json()
      if (data.ok) {
        setEditingId(null)
        await loadSchedules()
      }
    } catch {
      // Silently fail
    }
  }, [editCron, loadSchedules])

  const triggerNow = useCallback(async (id: string) => {
    setTriggering(id)
    try {
      const response = await fetch('/api/studio/schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, triggerNow: true }),
      })
      const data = await response.json()
      if (data.ok) {
        await loadSchedules()
      }
    } catch {
      // Silently fail
    } finally {
      setTriggering(null)
    }
  }, [loadSchedules])

  const formatNextRun = (dateStr?: string) => {
    if (!dateStr) return 'N/A'
    const date = new Date(dateStr)
    const now = new Date()
    const diffMs = date.getTime() - now.getTime()
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
    const diffMins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60))

    if (diffHours > 0) return `em ${diffHours}h ${diffMins}m`
    if (diffMins > 0) return `em ${diffMins}m`
    return 'iminentemente'
  }

  const describeCron = (cron: string) => {
    const descriptions: Record<string, string> = {
      '0 */6 * * *': 'A cada 6 horas',
      '0 2 * * *': 'Diariamente as 02:00',
      '0 */12 * * *': 'A cada 12 horas',
      '0 * * * *': 'A cada hora',
      '0 9 * * 1': 'Segundas as 09:00',
    }
    return descriptions[cron] || cron
  }

  if (loading) {
    return (
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="h-4 w-4 text-primary" />
            Agendamentos (Cron Jobs)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="rounded-lg">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-primary" />
            Agendamentos (Cron Jobs)
          </div>
          <Badge variant="outline">{schedules.length} jobs</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="mb-4 text-sm text-muted-foreground">
          Configure execucoes automaticas de importacao de historico e scans do crawler.
          Os jobs rodam no timezone America/Sao_Paulo.
        </p>

        <div className="space-y-3">
          {schedules.map((schedule) => (
            <div
              key={schedule.id}
              className="rounded-md border border-border/50 bg-background/50 p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{schedule.name}</span>
                    {schedule.enabled ? (
                      <Badge variant="default" className="text-[10px]">Ativo</Badge>
                    ) : (
                      <Badge variant="secondary" className="text-[10px]">Pausado</Badge>
                    )}
                  </div>

                  {editingId === schedule.id ? (
                    <div className="mt-2 flex items-center gap-2">
                      <Input
                        value={editCron}
                        onChange={(e) => setEditCron(e.target.value)}
                        placeholder="0 */6 * * *"
                        className="h-8 w-48 font-mono text-xs"
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => saveCron(schedule.id)}
                        className="h-6 px-2 text-xs"
                      >
                        Salvar
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingId(null)}
                        className="h-6 px-2 text-xs"
                      >
                        Cancelar
                      </Button>
                    </div>
                  ) : (
                    <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                      <code className="rounded bg-muted px-1.5 py-0.5 font-mono">
                        {schedule.cronExpression}
                      </code>
                      <span>{describeCron(schedule.cronExpression)}</span>
                    </div>
                  )}

                  {schedule.lastRunAt && (
                    <div className="mt-2 flex items-center gap-4 text-xs">
                      <div className="flex items-center gap-1">
                        <Timer className="h-3 w-3 text-muted-foreground" />
                        Ultima execucao: {new Date(schedule.lastRunAt).toLocaleString('pt-BR')}
                      </div>
                      {schedule.lastRunResult && (
                        <div className="flex items-center gap-1">
                          {schedule.lastRunResult.ok ? (
                            <CheckCircle2 className="h-3 w-3 text-green-400" />
                          ) : (
                            <AlertCircle className="h-3 w-3 text-destructive" />
                          )}
                          <span className={schedule.lastRunResult.ok ? 'text-green-400' : 'text-destructive'}>
                            {schedule.lastRunResult.ok ? 'Sucesso' : 'Falha'}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {schedule.enabled && schedule.nextRunAt && (
                    <div className="mt-1 text-xs text-muted-foreground">
                      Proxima execucao: <span className="text-primary">{formatNextRun(schedule.nextRunAt)}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => triggerNow(schedule.id)}
                    disabled={triggering === schedule.id}
                    title="Executar agora"
                  >
                    {triggering === schedule.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleEnabled(schedule.id, schedule.enabled)}
                    title={schedule.enabled ? 'Pausar' : 'Ativar'}
                  >
                    {schedule.enabled ? (
                      <Pause className="h-4 w-4 text-yellow-400" />
                    ) : (
                      <RotateCcw className="h-4 w-4 text-green-400" />
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditingId(schedule.id)
                      setEditCron(schedule.cronExpression)
                    }}
                    title="Editar cron"
                  >
                    <Clock className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
