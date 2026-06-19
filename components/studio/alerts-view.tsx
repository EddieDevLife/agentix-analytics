'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Loader2,
  Bell,
  BellOff,
  AlertTriangle,
  AlertCircle,
  Info,
  CheckCircle2,
  Eye,
  EyeOff,
  Play,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

type AlertRule = {
  id: string
  name: string
  description: string
  enabled: boolean
  severity: 'critical' | 'warning' | 'info'
  triggeredCount: number
  triggeredAt?: string
}

type AlertInstance = {
  id: string
  ruleId: string
  ruleName: string
  severity: 'critical' | 'warning' | 'info'
  triggeredAt: string
  message: string
  context: Record<string, unknown>
  acknowledged: boolean
}

type AlertsState = {
  rules: AlertRule[]
  instances: AlertInstance[]
}

export function AlertsView() {
  const [state, setState] = useState<AlertsState | null>(null)
  const [loading, setLoading] = useState(true)
  const [evaluating, setEvaluating] = useState(false)
  const [showAcked, setShowAcked] = useState(false)

  const loadAlerts = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/studio/alerts')
      const data = await response.json()
      if (data.ok) setState(data.state)
    } catch {
      // Silently fail
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAlerts()
  }, [loadAlerts])

  const evaluateAlerts = useCallback(async () => {
    setEvaluating(true)
    try {
      const response = await fetch('/api/studio/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'evaluate' }),
      })
      const data = await response.json()
      if (data.ok) {
        await loadAlerts()
      }
    } catch {
      // Silently fail
    } finally {
      setEvaluating(false)
    }
  }, [loadAlerts])

  const acknowledgeAlert = useCallback(async (alertId: string) => {
    try {
      const response = await fetch('/api/studio/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'acknowledge', alertId }),
      })
      const data = await response.json()
      if (data.ok) await loadAlerts()
    } catch {
      // Silently fail
    }
  }, [loadAlerts])

  const toggleRule = useCallback(async (ruleId: string, currentEnabled: boolean) => {
    try {
      const response = await fetch('/api/studio/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle_rule', ruleId, enabled: !currentEnabled }),
      })
      const data = await response.json()
      if (data.ok) await loadAlerts()
    } catch {
      // Silently fail
    }
  }, [loadAlerts])

  if (loading) {
    return (
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bell className="h-4 w-4 text-primary" />
            Sistema de Alertas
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

  const unackedAlerts = state?.instances.filter((a) => !a.acknowledged) ?? []
  const ackedAlerts = state?.instances.filter((a) => a.acknowledged) ?? []
  const displayAlerts = showAcked ? [...unackedAlerts, ...ackedAlerts] : unackedAlerts

  const severityIcon = (severity: string) => {
    if (severity === 'critical') return <AlertCircle className="h-4 w-4 text-destructive" />
    if (severity === 'warning') return <AlertTriangle className="h-4 w-4 text-yellow-400" />
    return <Info className="h-4 w-4 text-blue-400" />
  }

  return (
    <Card className="rounded-lg">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base">
          <div className="flex items-center gap-2">
            {unackedAlerts.length > 0 ? (
              <Bell className="h-4 w-4 text-destructive animate-pulse" />
            ) : (
              <BellOff className="h-4 w-4 text-muted-foreground" />
            )}
            Sistema de Alertas
            {unackedAlerts.length > 0 && (
              <Badge variant="destructive" className="text-[10px]">{unackedAlerts.length}</Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={evaluateAlerts}
              disabled={evaluating}
            >
              {evaluating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              Avaliar
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowAcked(!showAcked)}
            >
              {showAcked ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </Button>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="mb-4 text-sm text-muted-foreground">
          Regras automaticas que disparam alertas baseados em findings do Crawler e issues do Health Report.
          Alertas sao registrados no Pulse Events.
        </p>

        {/* Rules */}
        <div className="mb-4">
          <div className="mb-2 text-sm font-medium">Regras Ativas ({state?.rules.filter((r) => r.enabled).length}/{state?.rules.length})</div>
          <div className="grid gap-2 sm:grid-cols-2">
            {state?.rules.map((rule) => (
              <div
                key={rule.id}
                className="flex items-start justify-between gap-2 rounded-md border border-border/50 bg-background/50 p-2"
              >
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    {severityIcon(rule.severity)}
                    <span className="text-xs font-medium">{rule.name}</span>
                  </div>
                  <div className="mt-1 text-[10px] text-muted-foreground">{rule.description}</div>
                  {rule.triggeredCount > 0 && (
                    <div className="mt-1 text-[10px] text-muted-foreground">
                      Disparado {rule.triggeredCount}x
                      {rule.triggeredAt && ` - ultima: ${new Date(rule.triggeredAt).toLocaleTimeString('pt-BR')}`}
                    </div>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 w-6 p-0"
                  onClick={() => toggleRule(rule.id, rule.enabled)}
                >
                  {rule.enabled ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-green-400" />
                  ) : (
                    <BellOff className="h-3.5 w-3.5 text-muted-foreground" />
                  )}
                </Button>
              </div>
            ))}
          </div>
        </div>

        {/* Active Alerts */}
        {displayAlerts.length > 0 && (
          <div>
            <div className="mb-2 text-sm font-medium">
              Alertas {showAcked ? '(todos)' : '(nao reconhecidos)'} ({displayAlerts.length})
            </div>
            <div className="max-h-64 space-y-2 overflow-y-auto">
              {displayAlerts.slice(0, 20).map((alert) => (
                <div
                  key={alert.id}
                  className={`flex items-start justify-between gap-2 rounded-md border p-2 ${
                    alert.acknowledged
                      ? 'border-border/30 bg-muted/30 opacity-60'
                      : alert.severity === 'critical'
                        ? 'border-destructive/50 bg-destructive/10'
                        : alert.severity === 'warning'
                          ? 'border-yellow-500/50 bg-yellow-500/10'
                          : 'border-border/50 bg-background/50'
                  }`}
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      {severityIcon(alert.severity)}
                      <span className="text-xs font-medium">{alert.ruleName}</span>
                      {alert.acknowledged && <Badge variant="outline" className="text-[10px]">Reconhecido</Badge>}
                    </div>
                    <div className="mt-1 text-xs">{alert.message}</div>
                    <div className="mt-1 text-[10px] text-muted-foreground">
                      {new Date(alert.triggeredAt).toLocaleString('pt-BR')}
                    </div>
                  </div>
                  {!alert.acknowledged && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-xs"
                      onClick={() => acknowledgeAlert(alert.id)}
                    >
                      Reconhecer
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {unackedAlerts.length === 0 && ackedAlerts.length === 0 && (
          <div className="p-6 text-center text-sm text-muted-foreground">
            Nenhum alerta disparado ainda. Clique "Avaliar" para verificar.
          </div>
        )}
      </CardContent>
    </Card>
  )
}
