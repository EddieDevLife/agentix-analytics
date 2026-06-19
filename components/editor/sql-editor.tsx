'use client'

import { useCallback, useRef } from 'react'
import Editor, { type OnMount, type Monaco } from '@monaco-editor/react'
import type { editor, Position } from 'monaco-editor'
import { Loader2 } from 'lucide-react'

type SQLEditorProps = {
  value: string
  onChange: (value: string) => void
  onAnalyze?: () => void
  disabled?: boolean
}

export function SQLEditor({ value, onChange, onAnalyze, disabled }: SQLEditorProps) {
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null)
  const monacoRef = useRef<Monaco | null>(null)

  const handleEditorDidMount: OnMount = useCallback(
    (editor, monaco) => {
      editorRef.current = editor
      monacoRef.current = monaco

      // Configure SQL language
      monaco.languages.registerCompletionItemProvider('sql', {
        provideCompletionItems: (model: editor.ITextModel, position: Position) => {
          const word = model.getWordUntilPosition(position)
          const range = {
            startLineNumber: position.lineNumber,
            endLineNumber: position.lineNumber,
            startColumn: word.startColumn,
            endColumn: word.endColumn,
          }

          const keywords = [
            'SELECT', 'FROM', 'WHERE', 'JOIN', 'INNER', 'LEFT', 'RIGHT', 'OUTER',
            'ON', 'AND', 'OR', 'NOT', 'IN', 'EXISTS', 'BETWEEN', 'LIKE', 'IS',
            'NULL', 'GROUP', 'BY', 'HAVING', 'ORDER', 'ASC', 'DESC', 'LIMIT',
            'OFFSET', 'UNION', 'ALL', 'DISTINCT', 'AS', 'CASE', 'WHEN', 'THEN',
            'ELSE', 'END', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE',
            'CREATE', 'TABLE', 'INDEX', 'VIEW', 'WITH', 'CTE', 'OVER', 'PARTITION',
            'WINDOW', 'RANK', 'ROW_NUMBER', 'DENSE_RANK', 'LAG', 'LEAD', 'SUM',
            'COUNT', 'AVG', 'MIN', 'MAX', 'COALESCE', 'NULLIF', 'CAST', 'CONVERT',
          ]

          const suggestions = keywords.map((keyword) => ({
            label: keyword,
            kind: monaco.languages.CompletionItemKind.Keyword,
            insertText: keyword,
            range,
          }))

          return { suggestions }
        },
      })

      // Add keyboard shortcut for analyze
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
        onAnalyze?.()
      })

      // Set custom theme
      monaco.editor.defineTheme('lineage-dark', {
        base: 'vs-dark',
        inherit: true,
        rules: [
          { token: 'keyword', foreground: '93c5fd', fontStyle: 'bold' },
          { token: 'string', foreground: '86efac' },
          { token: 'number', foreground: 'fcd34d' },
          { token: 'comment', foreground: '6b7280', fontStyle: 'italic' },
          { token: 'operator', foreground: 'f9a8d4' },
        ],
        colors: {
          'editor.background': '#0a0a0a',
          'editor.foreground': '#fafafa',
          'editor.lineHighlightBackground': '#171717',
          'editor.selectionBackground': '#3b82f640',
          'editorCursor.foreground': '#3b82f6',
          'editorLineNumber.foreground': '#525252',
          'editorLineNumber.activeForeground': '#a1a1aa',
          'editor.inactiveSelectionBackground': '#3b82f620',
        },
      })

      monaco.editor.setTheme('lineage-dark')

      // Focus editor
      editor.focus()
    },
    [onAnalyze]
  )

  const handleChange = useCallback(
    (newValue: string | undefined) => {
      onChange(newValue || '')
    },
    [onChange]
  )

  return (
    <div className="h-full w-full rounded-lg overflow-hidden border border-border bg-[#0a0a0a]">
      <Editor
        height="100%"
        defaultLanguage="sql"
        value={value}
        onChange={handleChange}
        onMount={handleEditorDidMount}
        loading={
          <div className="flex items-center justify-center h-full bg-[#0a0a0a]">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        }
        options={{
          minimap: { enabled: false },
          fontSize: 14,
          fontFamily: 'var(--font-mono), JetBrains Mono, monospace',
          lineNumbers: 'on',
          roundedSelection: true,
          scrollBeyondLastLine: false,
          automaticLayout: true,
          tabSize: 2,
          wordWrap: 'on',
          padding: { top: 16, bottom: 16 },
          readOnly: disabled,
          renderLineHighlight: 'line',
          cursorBlinking: 'smooth',
          cursorSmoothCaretAnimation: 'on',
          smoothScrolling: true,
          bracketPairColorization: { enabled: true },
          guides: {
            bracketPairs: true,
            indentation: true,
          },
        }}
      />
    </div>
  )
}
