'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Activity,
  Bot,
  Braces,
  DatabaseZap,
  GitBranch,
  Home,
  PlugZap,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const navItems = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/studio', label: 'Studio', icon: DatabaseZap },
  { href: '/studio/lineage', label: 'Lineage', icon: GitBranch },
  { href: '/studio/databricks', label: 'Databricks', icon: Braces },
  { href: '/playground', label: 'Playground', icon: Bot },
]

type AppShellProps = {
  children: React.ReactNode
  title?: string
  description?: string
  actions?: React.ReactNode
}

export function AppShell({ children, title, description, actions }: AppShellProps) {
  const pathname = usePathname()

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-border bg-card/40 backdrop-blur lg:flex lg:flex-col">
        <div className="flex h-16 items-center gap-3 border-b border-border px-4">
          <OfficialLogoMark />
          <div>
            <p className="text-sm font-semibold">Agentix Analytics</p>
            <p className="text-xs text-muted-foreground">Studio + Playground</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon
            const active = item.href === '/'
              ? pathname === '/'
              : pathname === item.href || pathname.startsWith(`${item.href}/`)

            return (
              <Button
                key={item.href}
                variant={active ? 'secondary' : 'ghost'}
                className={cn('w-full justify-start gap-3', active && 'text-foreground')}
                asChild
              >
                <Link href={item.href}>
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              </Button>
            )
          })}
        </nav>

        <div className="border-t border-border p-4">
          <div className="rounded-lg border border-border bg-background/60 p-3">
            <div className="mb-2 flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-400" />
              <span className="text-sm font-medium">Ecossistema</span>
            </div>
            <div className="grid gap-2 text-xs text-muted-foreground">
              <div className="flex items-center justify-between">
                <span>Hive runtime</span>
                <Badge variant="outline">preview</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>MCP layer</span>
                <Badge variant="secondary">v1</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>Pulse</span>
                <Badge variant="outline">monitor</Badge>
              </div>
            </div>
          </div>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-3 border-b border-border bg-background/85 px-4 backdrop-blur lg:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2 lg:hidden">
              <OfficialLogoMark size="sm" />
              <span className="font-semibold">Agentix</span>
            </div>
            {title && <h1 className="truncate text-base font-semibold lg:text-lg">{title}</h1>}
            {description && <p className="hidden truncate text-xs text-muted-foreground sm:block">{description}</p>}
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="hidden gap-1.5 md:flex">
              <PlugZap className="h-3.5 w-3.5" />
              MCP Ready
            </Badge>
            {actions}
          </div>
        </header>

        <main className="min-h-[calc(100vh-4rem)]">{children}</main>
      </div>
    </div>
  )
}

function OfficialLogoMark({ size = 'md' }: { size?: 'sm' | 'md' }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'relative isolate flex shrink-0 items-center justify-center overflow-hidden border border-blue-200/30 bg-[radial-gradient(circle_at_30%_18%,rgba(255,255,255,0.32),transparent_28%),linear-gradient(145deg,#2563eb_0%,#6d5dfc_44%,#a855f7_100%)] shadow-[0_14px_34px_rgba(37,99,235,0.32),0_0_36px_rgba(139,92,246,0.26),inset_0_1px_0_rgba(255,255,255,0.3),inset_0_-14px_24px_rgba(15,23,42,0.28)] after:absolute after:inset-[-45%_18%_45%_-18%] after:rotate-[32deg] after:bg-white/25',
        size === 'sm' ? 'h-8 w-8 rounded-[10px]' : 'h-10 w-10 rounded-[13px]',
      )}
    >
      <span
        className={cn(
          'absolute border border-white/10 bg-[linear-gradient(135deg,rgba(255,255,255,0.16),transparent_46%),rgba(9,13,31,0.18)]',
          size === 'sm' ? 'inset-1 rounded-[7px]' : 'inset-1.5 rounded-[9px]',
        )}
      />
      <span
        className={cn(
          'relative z-10 leading-none drop-shadow-[0_2px_4px_rgba(10,10,11,0.45)]',
          size === 'sm' ? 'text-lg' : 'text-[22px]',
        )}
      >
        🧩
      </span>
    </div>
  )
}
