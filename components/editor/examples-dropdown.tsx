'use client'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { ChevronDown, FileCode2, BarChart2, Database, RefreshCw } from 'lucide-react'
import { sqlExamples, type SQLExample } from '@/lib/lineage/examples'

const categoryIcons = {
  analytics: BarChart2,
  etl: RefreshCw,
  reporting: FileCode2,
  transformation: Database,
}

const categoryLabels = {
  analytics: 'Analytics',
  etl: 'ETL',
  reporting: 'Relatorios',
  transformation: 'Transformacao',
}

type ExamplesDropdownProps = {
  onSelect: (example: SQLExample) => void
  disabled?: boolean
}

export function ExamplesDropdown({ onSelect, disabled }: ExamplesDropdownProps) {
  const groupedExamples = sqlExamples.reduce(
    (acc, example) => {
      if (!acc[example.category]) {
        acc[example.category] = []
      }
      acc[example.category].push(example)
      return acc
    },
    {} as Record<string, SQLExample[]>
  )

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={disabled} className="gap-2">
          <FileCode2 className="h-4 w-4" />
          Exemplos
          <ChevronDown className="h-3 w-3 opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        {Object.entries(groupedExamples).map(([category, examples], index) => {
          const Icon = categoryIcons[category as keyof typeof categoryIcons]
          return (
            <div key={category}>
              {index > 0 && <DropdownMenuSeparator />}
              <DropdownMenuLabel className="flex items-center gap-2 text-muted-foreground">
                <Icon className="h-3.5 w-3.5" />
                {categoryLabels[category as keyof typeof categoryLabels]}
              </DropdownMenuLabel>
              {examples.map((example) => (
                <DropdownMenuItem
                  key={example.id}
                  onClick={() => onSelect(example)}
                  className="flex flex-col items-start gap-0.5 cursor-pointer"
                >
                  <span className="font-medium">{example.name}</span>
                  <span className="text-xs text-muted-foreground line-clamp-1">
                    {example.description}
                  </span>
                </DropdownMenuItem>
              ))}
            </div>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
