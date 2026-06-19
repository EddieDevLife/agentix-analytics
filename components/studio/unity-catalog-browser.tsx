'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Database,
  FolderOpen,
  Loader2,
  RefreshCw,
  Table2,
  FolderArchive,
  FileText,
  Copy,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type {
  UnityCatalogInfo,
  UnitySchemaInfo,
  TableInfo,
  VolumeInfo,
  TableColumnInfo,
} from '@/lib/databricks/types'

type TableTypeBadge = TableInfo['table_type']

const tableTypeColors: Record<TableTypeBadge, string> = {
  MANAGED: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  EXTERNAL: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  VIEW: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  MATERIALIZED_VIEW: 'bg-pink-500/15 text-pink-300 border-pink-500/30',
  STREAMING_TABLE: 'bg-green-500/15 text-green-300 border-green-500/30',
  FOREIGN: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
}

function TableTypeBadge({ type }: { type: TableTypeBadge }) {
  return (
    <Badge variant="outline" className={cn('text-[10px]', tableTypeColors[type])}>
      {type.replace(/_/g, ' ')}
    </Badge>
  )
}

function ColumnRow({ column }: { column: TableColumnInfo }) {
  return (
    <div className="grid grid-cols-12 gap-2 py-1.5 text-xs border-b border-border/50 last:border-0">
      <span className="col-span-4 font-medium truncate">{column.name}</span>
      <span className="col-span-3 font-mono text-[10px] text-muted-foreground">{column.type}</span>
      <span className="col-span-5 text-muted-foreground truncate" title={column.comment || ''}>
        {column.comment || '—'}
      </span>
    </div>
  )
}

function TableDetailPanel({ table, onCopyFullName }: { table: TableInfo; onCopyFullName: (name: string) => void }) {
  return (
    <div className="space-y-3 p-3">
      <div className="flex items-center justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Table2 className="h-4 w-4 text-primary" />
            <span className="font-semibold text-sm truncate">{table.full_name}</span>
          </div>
        </div>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 w-6 p-0"
                onClick={() => onCopyFullName(table.full_name)}
              >
                <Copy className="h-3 w-3" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>Copy full name</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>

      <TableTypeBadge type={table.table_type} />

      {table.comment && (
        <p className="text-xs text-muted-foreground">{table.comment}</p>
      )}

      {table.owner && (
        <div className="text-xs text-muted-foreground">
          <span className="font-medium">Owner:</span> {table.owner}
        </div>
      )}

      {table.storage_location && (
        <div className="text-xs text-muted-foreground">
          <span className="font-medium">Location:</span>{' '}
          <span className="font-mono break-all">{table.storage_location}</span>
        </div>
      )}

      {table.view_definition && (
        <div className="space-y-1">
          <span className="text-xs font-medium">View Definition:</span>
          <pre className="max-h-32 overflow-auto rounded-md border border-border bg-[#0a0a0a] p-2 text-[10px] text-muted-foreground font-mono">
            {table.view_definition}
          </pre>
        </div>
      )}

      {table.columns && table.columns.length > 0 && (
        <div className="space-y-1">
          <div className="grid grid-cols-12 gap-2 text-[10px] font-medium text-muted-foreground uppercase tracking-wider px-1">
            <span className="col-span-4">Column</span>
            <span className="col-span-3">Type</span>
            <span className="col-span-5">Comment</span>
          </div>
          <ScrollArea className="max-h-48">
            {table.columns.map((col, idx) => (
              <ColumnRow key={idx} column={col} />
            ))}
          </ScrollArea>
        </div>
      )}
    </div>
  )
}

function VolumeDetailPanel({ volume }: { volume: VolumeInfo }) {
  return (
    <div className="space-y-3 p-3">
      <div className="flex items-center gap-2">
        <FolderArchive className="h-4 w-4 text-primary" />
        <span className="font-semibold text-sm">{volume.full_name}</span>
      </div>

      <Badge variant="outline" className={cn(
        'text-[10px]',
        volume.volume_type === 'MANAGED'
          ? 'bg-blue-500/15 text-blue-300 border-blue-500/30'
          : 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      )}>
        {volume.volume_type}
      </Badge>

      {volume.comment && (
        <p className="text-xs text-muted-foreground">{volume.comment}</p>
      )}

      <div className="text-xs text-muted-foreground">
        <span className="font-medium">Location:</span>{' '}
        <span className="font-mono break-all">{volume.storage_location}</span>
      </div>

      {volume.owner && (
        <div className="text-xs text-muted-foreground">
          <span className="font-medium">Owner:</span> {volume.owner}
        </div>
      )}
    </div>
  )
}

export function UnityCatalogBrowser() {
  const [catalogs, setCatalogs] = useState<UnityCatalogInfo[]>([])
  const [tablesBySchema, setTablesBySchema] = useState<Record<string, TableInfo[]>>({})
  const [volumesBySchema, setVolumesBySchema] = useState<Record<string, VolumeInfo[]>>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [expandedCatalogs, setExpandedCatalogs] = useState<Set<string>>(new Set())
  const [expandedSchemas, setExpandedSchemas] = useState<Set<string>>(new Set())
  const [selectedTable, setSelectedTable] = useState<TableInfo | null>(null)
  const [selectedVolume, setSelectedVolume] = useState<VolumeInfo | null>(null)
  const [tableLoading, setTableLoading] = useState(false)
  const [copied, setCopied] = useState(false)

  const loadCatalogs = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/databricks/unity-catalog/catalogs')
      const data = await response.json()
      if (!data.ok) {
        setError(data.error || 'Failed to load catalogs.')
        setCatalogs([])
        return
      }
      setCatalogs(data.catalogs || [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load catalogs.')
      setCatalogs([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadCatalogs()
  }, [loadCatalogs])

  const [schemasState, setSchemasState] = useState<Record<string, UnitySchemaInfo[]>>({})

  const loadSchemasFixed = useCallback(async (catalogName: string) => {
    if (schemasState[catalogName]) return

    try {
      const response = await fetch(
        `/api/databricks/unity-catalog/schemas?catalog_name=${encodeURIComponent(catalogName)}`,
      )
      const data = await response.json()
      if (data.ok) {
        setSchemasState((prev) => ({ ...prev, [catalogName]: data.schemas || [] }))
      }
    } catch {
      // Silently fail
    }
  }, [schemasState])

  const loadTablesAndVolumes = useCallback(async (catalogName: string, schemaName: string) => {
    const schemaKey = `${catalogName}.${schemaName}`
    if (tablesBySchema[schemaKey]) return

    try {
      const [tablesResponse, volumesResponse] = await Promise.all([
        fetch(
          `/api/databricks/unity-catalog/tables?catalog_name=${encodeURIComponent(catalogName)}&schema_name=${encodeURIComponent(schemaName)}`,
        ),
        fetch(
          `/api/databricks/unity-catalog/volumes?catalog_name=${encodeURIComponent(catalogName)}&schema_name=${encodeURIComponent(schemaName)}`,
        ),
      ])

      const tablesData = await tablesResponse.json()
      const volumesData = await volumesResponse.json()

      if (tablesData.ok) {
        setTablesBySchema((prev) => ({ ...prev, [schemaKey]: tablesData.tables || [] }))
      }
      if (volumesData.ok) {
        setVolumesBySchema((prev) => ({ ...prev, [schemaKey]: volumesData.volumes || [] }))
      }
    } catch {
      // Silently fail
    }
  }, [tablesBySchema])

  const loadTableDetails = useCallback(async (catalogName: string, schemaName: string, tableName: string) => {
    setTableLoading(true)
    try {
      const response = await fetch(
        `/api/databricks/unity-catalog/tables?catalog_name=${encodeURIComponent(catalogName)}&schema_name=${encodeURIComponent(schemaName)}&table_name=${encodeURIComponent(tableName)}`,
      )
      const data = await response.json()
      if (data.ok) {
        setSelectedTable(data.table)
      }
    } catch {
      // Silently fail
    } finally {
      setTableLoading(false)
    }
  }, [])

  const toggleCatalog = useCallback(async (catalogName: string) => {
    setExpandedCatalogs((prev) => {
      const next = new Set(prev)
      if (next.has(catalogName)) {
        next.delete(catalogName)
      } else {
        next.add(catalogName)
        loadSchemasFixed(catalogName)
      }
      return next
    })
    setSelectedTable(null)
    setSelectedVolume(null)
  }, [loadSchemasFixed])

  const toggleSchema = useCallback(async (catalogName: string, schemaName: string) => {
    const key = `${catalogName}.${schemaName}`
    setExpandedSchemas((prev) => {
      const next = new Set(prev)
      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
        loadTablesAndVolumes(catalogName, schemaName)
      }
      return next
    })
    setSelectedTable(null)
    setSelectedVolume(null)
  }, [loadTablesAndVolumes])

  const selectTable = useCallback((table: TableInfo) => {
    setSelectedTable(table)
    setSelectedVolume(null)
    if (!table.columns || table.columns.length === 0) {
      loadTableDetails(table.catalog_name, table.schema_name, table.name)
    }
  }, [loadTableDetails])

  const selectVolume = useCallback((volume: VolumeInfo) => {
    setSelectedVolume(volume)
    setSelectedTable(null)
  }, [])

  const copyFullName = useCallback((name: string) => {
    navigator.clipboard.writeText(name)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }, [])

  const schemaKey = (catalog: string, schema: string) => `${catalog}.${schema}`

  return (
    <Card className="rounded-lg">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-primary" />
            Unity Catalog Browser
          </div>
          <Button variant="ghost" size="sm" onClick={loadCatalogs} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {error && (
          <div className="mb-3 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            {error}
          </div>
        )}

        <div className="grid gap-3 lg:grid-cols-2">
          {/* Tree View */}
          <ScrollArea className="h-96 rounded-md border border-border bg-background/50">
            <div className="p-2 space-y-1">
              {catalogs.length === 0 && !loading && !error && (
                <div className="p-4 text-center text-sm text-muted-foreground">
                  No catalogs found. Check Databricks connection.
                </div>
              )}

              {catalogs.map((catalog) => {
                const schemas = schemasState[catalog.name] || []
                const isExpanded = expandedCatalogs.has(catalog.name)

                return (
                  <div key={catalog.name}>
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent/50"
                      onClick={() => toggleCatalog(catalog.name)}
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      )}
                      <Database className="h-4 w-4 shrink-0 text-blue-400" />
                      <span className="truncate font-medium">{catalog.name}</span>
                      {catalog.comment && (
                        <span className="ml-auto truncate text-[10px] text-muted-foreground" title={catalog.comment}>
                          {catalog.comment}
                        </span>
                      )}
                    </button>

                    {isExpanded && (
                      <div className="ml-4 space-y-1 border-l border-border/50 pl-2">
                        {schemas.length === 0 && (
                          <div className="px-2 py-1 text-xs text-muted-foreground">Loading schemas...</div>
                        )}

                        {schemas.map((schema) => {
                          const sKey = schemaKey(catalog.name, schema.name)
                          const isSchemaExpanded = expandedSchemas.has(sKey)
                          const schemaTables = tablesBySchema[sKey] || []
                          const schemaVolumes = volumesBySchema[sKey] || []

                          return (
                            <div key={sKey}>
                              <button
                                type="button"
                                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent/50"
                                onClick={() => toggleSchema(catalog.name, schema.name)}
                              >
                                {isSchemaExpanded ? (
                                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                )}
                                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                                <span className="truncate">{schema.name}</span>
                              </button>

                              {isSchemaExpanded && (
                                <div className="ml-4 space-y-1 border-l border-border/50 pl-2">
                                  {/* Tables */}
                                  {schemaTables.map((table) => (
                                    <button
                                      key={table.full_name}
                                      type="button"
                                      className={cn(
                                        'flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-xs hover:bg-accent/50',
                                        selectedTable?.full_name === table.full_name && 'bg-accent',
                                      )}
                                      onClick={() => selectTable(table)}
                                    >
                                      <Table2 className="h-3 w-3 shrink-0 text-emerald-400" />
                                      <span className="truncate">{table.name}</span>
                                      <TableTypeBadge type={table.table_type} />
                                    </button>
                                  ))}

                                  {/* Volumes */}
                                  {schemaVolumes.map((volume) => (
                                    <button
                                      key={volume.full_name}
                                      type="button"
                                      className={cn(
                                        'flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-xs hover:bg-accent/50',
                                        selectedVolume?.full_name === volume.full_name && 'bg-accent',
                                      )}
                                      onClick={() => selectVolume(volume)}
                                    >
                                      <FolderArchive className="h-3 w-3 shrink-0 text-violet-400" />
                                      <span className="truncate">{volume.name}</span>
                                    </button>
                                  ))}

                                  {schemaTables.length === 0 && schemaVolumes.length === 0 && (
                                    <div className="px-2 py-1 text-[10px] text-muted-foreground">Empty schema</div>
                                  )}
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </ScrollArea>

          {/* Detail Panel */}
          <ScrollArea className="h-96 rounded-md border border-border bg-background/50">
            {tableLoading ? (
              <div className="flex items-center justify-center h-32">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : selectedTable ? (
              <TableDetailPanel table={selectedTable} onCopyFullName={copyFullName} />
            ) : selectedVolume ? (
              <VolumeDetailPanel volume={selectedVolume} />
            ) : (
              <div className="flex flex-col items-center justify-center h-32 text-center">
                <FileText className="h-8 w-8 text-muted-foreground/50" />
                <p className="mt-2 text-sm text-muted-foreground">
                  Select a table or volume to view details
                </p>
                {copied && (
                  <Badge variant="secondary" className="mt-2 text-xs">
                    Name copied!
                  </Badge>
                )}
              </div>
            )}
          </ScrollArea>
        </div>
      </CardContent>
    </Card>
  )
}
