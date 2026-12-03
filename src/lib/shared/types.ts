// Types shared by the server and the browser. Everything here is plain JSON.

export type ApprovalMode = "ask" | "controlled" | "full";

export type ActionStatus = "pending" | "approved" | "rejected" | "executing" | "succeeded" | "failed" | "cancelled" | "expired";
export interface PermissionPolicy { preapprovedOperations: string[]; allowedDestinations: string[]; maxActionsPerDay: number; }
export type ExecutionActionOperation = "github.public.read" | "mcp.read.invoke";
export interface ExecutionExternalAction { operation: ExecutionActionOperation; arguments: unknown; }
export interface ActionRequest {
  id: string; agentId: string; conversationId: string | null; executionRunId: string | null; executionTaskId: string | null;
  tool: string; operation: string; arguments: unknown; preview: string; permissionLevel: ApprovalMode;
  decision: "allowed" | "approval-required" | "denied"; reason: string; status: ActionStatus; createdAt: string; expiresAt: string | null; decidedAt: string | null; result: unknown; error: string | null; simulated: boolean; invocationCount: number; audit?: Array<{ event: string; reason: string; createdAt: string }>;
}

export interface BotTools {
  /** Tavily search, extract and crawl. */
  webSearch: boolean;
  /** Read and update the bot's MEMORY.md. */
  memory: boolean;
  /** Let the model write one TypeScript function that calls several tools at once. */
  codeMode: boolean;
  /** A real browser (Playwright) the bot can drive. */
  browser: boolean;
  /** The bot may stop and ask you a question with a card in chat. */
  askUser: boolean;
}

export interface Bot {
  id: string;
  name: string;
  /** Lowercase handle used for @mentions in rooms. */
  handle: string;
  title: string;
  description: string;
  instructions: string;
  emoji: string;
  color: string;
  model: string;
  /** Owner-controlled routing preferences. Legacy bots retain `model` as Nebius fixed mode. */
  modelConfig?: AgentModelConfig;
  tools: BotTools;
  /** Connection ids this bot may use: `composio:<toolkit>` or `mcp:<serverId>`. */
  connections: string[];
  approval: ApprovalMode;
  permissionPolicy?: PermissionPolicy;
  /** Optional Agent Factory metadata. Older/manual bot records remain valid without it. */
  agentConfig?: AgentFactoryMetadata;
  pinned: boolean;
  createdAt: string;
}

export type ModelProviderId = "nebius" | "openai-compatible" | "ollama" | "mock";
export type ModelRoutingMode = "fixed" | "automatic";
export type TaskCategory = "general" | "planning" | "research" | "coding" | "math" | "writing" | "structured" | "tools";
export interface AgentModelConfig {
  providerId: ModelProviderId;
  primaryModel: string;
  routingMode: ModelRoutingMode;
  fallbackModels?: Array<{ providerId: ModelProviderId; model: string; preferredCategory?: TaskCategory }>;
  localOnly?: boolean;
  maxOutputTokens?: number;
  maxEstimatedCostUsd?: number;
}
export interface ModelProviderStatus {
  id: ModelProviderId; name: string; kind: "hosted" | "local" | "simulated";
  status: "unconfigured" | "configured-unverified" | "verified" | "failed";
  models: ModelOption[]; lastVerifiedAt: string | null; error: string | null;
}
export interface ModelRoute { providerId: ModelProviderId; model: string; category: TaskCategory; reason: string; fallbackAttempt: number; }
export interface ModelUsageRecord {
  id: string; agentId: string; conversationId: string | null; executionRunId: string | null; taskId: string | null;
  providerId: ModelProviderId; model: string; inputTokens: number | null; outputTokens: number | null; totalTokens: number | null;
  usageKind: "reported" | "estimated" | "unknown" | "simulated"; durationMs: number | null; success: boolean;
  cachedInputTokens?: number | null; reasoningTokens?: number | null;
  fallbackAttempt: number; estimatedCostUsd: number | null; currency: string; pricingVersion: string | null; createdAt: string; error: string | null; routingReason: string;
}

export type AgentFactoryGenerationMode = "mock" | "live" | "template";

/** Extensible metadata for future skill and memory runtimes; skills are descriptive tags today. */
export interface AgentFactoryMetadata {
  source: "factory" | "template";
  generationMode: AgentFactoryGenerationMode;
  templateId?: string;
  creationRequest: string;
  skillIds: string[];
  memory: { enabled: boolean; storage: "markdown" };
  expectedOutputFormat: string;
}

export type BotInput = Omit<Bot, "id" | "createdAt" | "handle" | "connections"> & { handle?: string; connections?: string[] };

/** Editable JSON configuration returned by the Agent Factory preview. */
export interface AgentFactoryDraft extends BotInput {
  handle: string;
  agentConfig: AgentFactoryMetadata;
  generationLabel: string;
}

export type RoomResponder = "auto" | "lead" | "everyone";

export interface Room {
  id: string;
  name: string;
  topic: string;
  emoji: string;
  memberIds: string[];
  leadId: string | null;
  responder: RoomResponder;
  pinned: boolean;
  createdAt: string;
}

export type RoomInput = Omit<Room, "id" | "createdAt">;

/** `dm:<botId>` or `room:<roomId>`. */
export type ConversationId = string;

export interface Source {
  title: string;
  url: string;
}

export type ToolStatus = "running" | "awaiting-approval" | "done" | "error" | "denied";

export type Part =
  | { kind: "text"; text: string }
  | { kind: "reasoning"; text: string }
  | {
      kind: "tool";
      toolCallId: string;
      name: string;
      label: string;
      detail?: string;
      status: ToolStatus;
      preview?: string;
      sources?: Source[];
    }
  | {
      kind: "question";
      toolCallId: string;
      question: string;
      options: { label: string; description?: string }[];
      answer?: string;
    };

export type MessageStatus = "streaming" | "done" | "error" | "stopped";

export interface RouteNote {
  by: "mention" | "jev" | "lead" | "everyone" | "handoff";
  confidence?: number;
}

export interface ChatMessage {
  id: string;
  conversationId: ConversationId;
  role: "user" | "bot" | "notice";
  botId?: string;
  createdAt: string;
  status: MessageStatus;
  parts: Part[];
  model?: string;
  usage?: { input: number; output: number; costUsd: number | null };
  route?: RouteNote;
  error?: string;
}

export interface ConversationSummary {
  id: ConversationId;
  lastMessage?: { text: string; createdAt: string; author: string };
  running: string[];
  unread: number;
}

export interface ModelOption {
  id: string;
  label: string;
  provider: string;
  context: number;
  tools: boolean;
  reasoning: boolean;
  vision: boolean;
  inputPerM: number | null;
  outputPerM: number | null;
  live: boolean;
}

export interface AppStatus {
  mock: boolean;
  publicDemo?: boolean;
  visitorWorkspace?: boolean;
  keys: { nebius: boolean; tavily: boolean; jev: boolean; browserbase: boolean; composio: boolean };
  dataDir: string;
}

/** Persistent Module D execution data returned by the execution API. */
export type ExecutionMode = "mock" | "live";
export type ExecutionRunStatus = "pending" | "running" | "blocked" | "completed" | "failed" | "cancelled";
export type ExecutionTaskStatus = "pending" | "blocked" | "running" | "succeeded" | "failed" | "cancelled" | "skipped";

export interface ExecutionTaskInput {
  key: string;
  title: string;
  agentId: string;
  input?: unknown;
  dependsOn?: string[];
  requiresApproval?: boolean;
  maxAttempts?: number;
  timeoutMs?: number;
  skillId?: string;
  skillInput?: unknown;
  /** Explicit registered operation; never inferred from free-form task text at execution time. */
  externalAction?: ExecutionExternalAction;
}

export interface CreateExecutionRunInput {
  name: string;
  concurrencyLimit?: number;
  executionMode?: ExecutionMode;
  /** Set only for a persisted Chief of Staff run. */
  originalInstruction?: string;
  planningRationale?: string;
  planningMode?: ExecutionMode;
  tasks: ExecutionTaskInput[];
}

export interface ExecutionTask {
  id: string;
  runId: string;
  title: string;
  agentId: string;
  status: ExecutionTaskStatus;
  requiresApproval: boolean;
  approvedAt: string | null;
  dependencies: string[];
  input: unknown;
  output: unknown;
  error: string | null;
  attempts: number;
  maxAttempts: number;
  timeoutMs: number;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface ExecutionDependencyOutput {
  taskId: string;
  title: string;
  agentId: string;
  output: unknown;
}

export type ExecutionTaskCounts = Record<ExecutionTaskStatus, number>;

export interface ExecutionRun {
  id: string;
  name: string;
  status: ExecutionRunStatus;
  concurrencyLimit: number;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  error: string | null;
  executionMode: ExecutionMode;
  originalInstruction?: string | null;
  planningRationale?: string | null;
  planningMode?: ExecutionMode | null;
  /** Set when this run was created by a persisted scheduled workflow. */
  scheduledWorkflowId?: string | null;
  scheduleTrigger?: "automatic" | "manual" | null;
  tasks?: ExecutionTask[];
  /** Included on run-list responses for a compact progress summary. */
  taskCount?: number;
  taskCounts?: ExecutionTaskCounts;
}

export type WorkflowSchedule =
  | { kind: "minutes"; every: number }
  | { kind: "hours"; every: number }
  | { kind: "daily"; time: string }
  | { kind: "weekly"; day: number; time: string };

export type ScheduledWorkflowStatus = "active" | "paused";
export type ScheduledOccurrenceStatus = "claimed" | "creating" | "started" | "completed" | "failed" | "cancelled";

export interface ScheduledWorkflow {
  id: string;
  name: string;
  description: string;
  objective: string;
  plan: CreateExecutionRunInput;
  agentIds: string[];
  schedule: WorkflowSchedule;
  timezone: string;
  status: ScheduledWorkflowStatus;
  createdAt: string;
  updatedAt: string;
  lastExecutedAt: string | null;
  nextRunAt: string | null;
  lastRunStatus: ExecutionRunStatus | null;
  lastRunId: string | null;
  lastError: string | null;
}

export interface ScheduledWorkflowOccurrence {
  id: string;
  workflowId: string;
  trigger: "automatic" | "manual";
  scheduledFor: string;
  status: ScheduledOccurrenceStatus;
  runId: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  error: string | null;
}

export interface CreateScheduledWorkflowInput {
  name: string;
  description?: string;
  objective: string;
  plan: CreateExecutionRunInput;
  schedule: WorkflowSchedule;
  timezone?: string;
  active?: boolean;
}

export interface ChiefOfStaffTask {
  key: string;
  title: string;
  instructions: string;
  agentId: string;
  dependsOn: string[];
  rationale: string;
  isFinalConsolidation: boolean;
  skillId?: string;
  skillInput?: unknown;
  externalAction?: ExecutionExternalAction;
}

export interface ChiefOfStaffPlan {
  rationale: string;
  tasks: ChiefOfStaffTask[];
  planningMode: ExecutionMode;
  planningLabel: string;
}

export interface CreateChiefOfStaffRunInput {
  name: string;
  concurrencyLimit: number;
  executionMode: ExecutionMode;
  originalInstruction: string;
  planningMode: ExecutionMode;
  plan: ChiefOfStaffPlan;
}

/** Events the server pushes to the browser over one SSE stream. */
export type ServerEvent =
  | { type: "message"; message: ChatMessage }
  | { type: "delta"; conversationId: ConversationId; messageId: string; partIndex: number; kind: "text" | "reasoning"; delta: string }
  | { type: "running"; conversationId: ConversationId; botIds: string[] }
  | { type: "bots-changed" }
  | { type: "rooms-changed" }
  | { type: "memory-changed"; botId: string }
  /** A bot's Browserbase live view opened (url) or closed (null). */
  | { type: "browser-session"; botId: string; liveUrl: string | null }
  | { type: "connections-changed" };

/** An app from Composio's catalog, with this install's connection state. */
export interface ComposioApp {
  slug: string;
  name: string;
  logo?: string;
  connected: boolean;
}

/** A remote MCP server you added. The token never leaves the server. */
export interface McpServer {
  id: string;
  name: string;
  url: string;
  hasToken: boolean;
  headerNames: string[];
}

export interface ConnectionsState {
  composio: { enabled: boolean; apps: ComposioApp[]; error?: string };
  mcpServers: McpServer[];
}

/** Something a bot can be given access to. */
export interface ConnectionOption {
  id: string;
  name: string;
  kind: "composio" | "mcp";
  logo?: string;
}
