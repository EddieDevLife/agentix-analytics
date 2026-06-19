export const AGENTIX_CONTRACT_VERSION = "agentix.contracts.v1" as const;

export type AgentixSchemaVersion = typeof AGENTIX_CONTRACT_VERSION;

export type ToolKind = "internal" | "mcp" | "databricks";
export type McpTransport = "http" | "stdio" | "mock" | "internal";

export type ToolDefinition = {
  id: string;
  name: string;
  description?: string;
  kind: ToolKind;
  serverId?: string;
  inputSchema?: Record<string, unknown>;
  dangerous?: boolean;
};

export type McpServerConfig = {
  id: string;
  name: string;
  transport: McpTransport;
  endpoint?: string;
  command?: string;
  credentialEnvVar?: string;
  enabled: boolean;
};

export type AgentDefinition = {
  id: string;
  humanName: string;
  role: string;
  goal: string;
  prompt: string;
  tools: string[];
  dependsOn: string[];
};

export type WorkflowEdge = {
  id: string;
  from: string;
  to: string;
};

export type AgentWorkflow = {
  schemaVersion?: AgentixSchemaVersion;
  id: string;
  name: string;
  agents: AgentDefinition[];
  edges: WorkflowEdge[];
  mcpServers: McpServerConfig[];
};

export type HiveRunRequest = {
  schemaVersion: AgentixSchemaVersion;
  workflowId?: string;
  workflow: AgentWorkflow;
  input: string;
  mode: "preview" | "execute";
};

export type WorkflowValidation = {
  schemaVersion: AgentixSchemaVersion;
  valid: boolean;
  errors: string[];
  warnings: string[];
  executionOrder: string[];
  [key: string]: unknown;
};

export type HiveExecuteResponse = {
  schemaVersion: AgentixSchemaVersion;
  valid: boolean;
  executed: boolean;
  accepted: boolean;
  runId?: string;
  errors?: string[];
  warnings?: string[];
  [key: string]: unknown;
};

export type PulseEvent = {
  schemaVersion: AgentixSchemaVersion;
  id: string;
  type: string;
  source: string;
  timestamp: string;
  payload: Record<string, unknown>;
  metadata: Record<string, unknown>;
  correlationId?: string;
};

export type HiveEvent = {
  schemaVersion?: AgentixSchemaVersion;
  type: string;
  [key: string]: unknown;
};

export type PulseSnapshot = {
  schemaVersion?: AgentixSchemaVersion;
  activeRun: Record<string, unknown> | null;
  recentRuns: Record<string, unknown>[];
  agents: Record<string, unknown>[];
  integrations: Record<string, unknown>[];
  messages: Record<string, unknown>[];
  artifacts: Record<string, unknown>[];
  systemLogs: string[];
  monitoredRepo?: string;
};

export type LineageRecord = {
  schemaVersion: AgentixSchemaVersion;
  id: string;
  runId?: string;
  productSlug?: string;
  sqlQuery?: string;
  sqlHash: string;
  lineageJson: Record<string, unknown>;
  validatedAt: string;
  status: string;
  [key: string]: unknown;
};

export type VaultDelivery = {
  schemaVersion: AgentixSchemaVersion;
  id: string;
  productSlug: string;
  path: string;
  status: string;
  createdAt: string;
  metadata?: Record<string, unknown>;
  [key: string]: unknown;
};

export type MagenMetric = {
  schemaVersion: AgentixSchemaVersion;
  id: string;
  name: string;
  value: number;
  unit?: string;
  dimensions?: Record<string, unknown>;
  recordedAt: string;
};
