# Agentix Analytics — Data Engineering Studio

Aplicacao modular de interacao do ecossistema **Agentix**, com Playground de agentes, Data Engineering Studio, MCP integrations e Databricks tools.

## Release Model

- `agentix-analytics` is the private source repository for the Studio, Playground, MCP and Databricks surface.
- The public snapshot lives in `agentix-release/analise-de-logs-databricks` and is refreshed from this repo when we publish the public surface.
- `agentix-clean-staging` is retired and no longer participates in the release workflow.


## 🧩 Peça do Ecossistema Agentix

- **Agentix-Hive:** Runtime/orquestrador real dos agentes IA
- **Agentix-Analytics (Este projeto):** Playground, Studio, MCP e Databricks tools
- **Agentix-Pulse:** Monitoramento em tempo real de eventos
- **Agentix-MAGEN:** Painel gerencial do ecossistema
- **Agentix-Vault:** Entregas publicadas

## 🚀 Funcionalidades

### Data Engineering Studio
- **Lineage Analyzer:** Linhagem SQL com grafo interativo
- **SQL Contract Health:** Risco e quebra de contrato
- **Impact Analysis:** Blast radius de mudancas
- **Data Quality Checklist:** Pre-promocao de pipelines
- **Databricks Studio:** ai_extract, SQL Warehouse, Unity Catalog
- **Data Health Report:** Score 0-100 com 8 tipos de issues
- **Architecture Map:** Grafo ReactFlow com 6 tipos de nos
- **Data Crawler:** Scanner read-only com deteccao de PII

### Agent Playground
- Canvas visual com criacao de agentes
- Editor Monaco para prompts
- Export/import de workflows JSON
- Associacao de tools internas e MCP
- Preview e execucao via Hive

### MCP Integration
- Registry de servidores MCP
- 3 transports: HTTP, stdio, internal
- Tools do Crawler: scan, findings_by_type, health_score
- Bloqueio de tools perigosas sem confirmacao

### Observabilidade
- **Sentry:** Error tracking + APM (client/server/edge)
- **Vercel Analytics:** Metricas de uso
- **Pulse Events:** Registro local e forward remoto

### Agendamento e Alertas
- **Cron Scheduler:** Jobs automaticos (import, crawler)
- **Alert System:** 7 regras baseadas em findings e health
- **Export Reports:** JSON, CSV, Markdown

## 🛠️ Como Iniciar

### Pré-requisitos
- Node.js 20+
- Pnpm 10+

### Instalação
```bash
pnpm install
```

### Configuração
Copie `.env.example` para `.env.local`:
```bash
cp .env.example .env.local
```

Variaveis obrigatorias para features Databricks:
```env
DATABRICKS_HOST=https://your-workspace.cloud.databricks.com
DATABRICKS_TOKEN=dapi...
DATABRICKS_SQL_WAREHOUSE_ID=abc123
```

Para Sentry (error tracking):
```env
NEXT_PUBLIC_SENTRY_DSN=https://...@sentry.io/...
```

### Desenvolvimento
```bash
pnpm dev
```

### Build
```bash
pnpm build
```

## 📡 API Routes

| Rota | Método | Descrição |
|---|---|---|
| `/api/analyze` | POST | Analise de linhagem SQL |
| `/api/playground/workflows` | GET/POST/DELETE | CRUD de workflows |
| `/api/hive/playground-preview` | POST | Preview via Hive |
| `/api/hive/execute` | POST | Execucao via Hive |
| `/api/mcp/servers` | GET/POST | Gerenciar servidores MCP |
| `/api/mcp/tools` | GET | Listar tools de um servidor |
| `/api/mcp/invoke` | POST | Invocar MCP tool |
| `/api/databricks/status` | GET | Status da conexao |
| `/api/databricks/sql/preview` | POST | Preview SQL read-only |
| `/api/databricks/ai-extract/preview` | POST | Preview ai_extract |
| `/api/databricks/unity-catalog/*` | GET | Unity Catalog browser |
| `/api/databricks/jobs` | GET | Jobs list/get/runs/run-now |
| `/api/databricks/pipelines` | GET | Pipelines list/get/start/stop |
| `/api/databricks/tool-proxy` | POST | 9 Databricks tools executaveis |
| `/api/pulse/events` | GET/POST | Registro e stats de eventos |
| `/api/studio/history` | GET | Historico de runs do Studio |
| `/api/studio/baseline` | GET/POST | Baseline de linhagem |
| `/api/studio/compare` | POST | Comparar linhagem vs baseline |
| `/api/studio/health-report` | POST | Gerar Data Health Report |
| `/api/studio/import-history` | POST | Importar historico para Pulse |
| `/api/studio/schedules` | GET/POST | Cron scheduler |
| `/api/studio/alerts` | GET/POST | Alert system |
| `/api/studio/export` | POST | Export de relatorios |
| `/api/studio/architecture-map` | GET | Architecture map data |
| `/api/studio/crawler` | POST | Data Crawler scan |
| `/api/health` | GET | Health check |

## 🔒 Segurança

- **Security Scan CI:** npm audit + Snyk em cada PR
- **SQL Injection Protection:** Parser local valida queries
- **MCP Dangerous Tools:** Bloqueio sem confirmacao explicita
- **Sentry:** Error tracking com PII filtering

## 📊 CI/CD

- **CI:** Lint + Build em cada PR
- **Security Scan:** npm audit + Snyk (falha soft sem token)
- **Deploy:** Vercel (automatico na main)

---

Desenvolvido por [EddieDevLife](https://github.com/EddieDevLife)
