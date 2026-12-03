import type { MemoryCatalog, MemoryDocument, MemoryTarget } from "@/lib/shared/scoped-memory";
import type { CollaborationDraft, CollaborationSession, RoomInstallResult } from "@/lib/shared/collaboration";
import type {
  AppStatus,
  ActionRequest,
  Bot,
  BotInput,
  ChatMessage,
  ComposioApp,
  ConnectionsState,
  ConversationId,
  ConversationSummary,
  CreateExecutionRunInput,
  CreateChiefOfStaffRunInput,
  ChiefOfStaffPlan,
  AgentFactoryDraft,
  AgentFactoryGenerationMode,
  ExecutionRun,
  ExecutionTask,
  McpServer,
  ModelOption,
  Room,
  RoomInput,
  CreateScheduledWorkflowInput,
  ScheduledWorkflow,
  ScheduledWorkflowOccurrence,
  ModelProviderStatus,
  ModelUsageRecord,
} from "@/lib/shared/types";

async function call<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: init?.json !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

const conv = (id: ConversationId) => `/api/conversations/${encodeURIComponent(id)}`;

export interface Bootstrap {
  status: AppStatus;
  bots: Bot[];
  rooms: Room[];
  conversations: ConversationSummary[];
  models: ModelOption[];
  /** botId → Browserbase live view URL for bots with an open browser. */
  liveViews: Record<string, string>;
}

export const api = {
  memoryCatalog: () => call<{ catalog: MemoryCatalog }>("/api/memory/catalog"),
  changeMemoryCatalog: (input: { action: "create"; name: string } | { action: "link"; roomId: string; projectId: string | null }) => call<{ catalog: MemoryCatalog }>("/api/memory/catalog", { method: "POST", json: input }),
  scopedMemory: (target: MemoryTarget) => call<{ document: MemoryDocument }>(`/api/memory?scope=${encodeURIComponent(target.scope)}&id=${encodeURIComponent(target.id)}`),
  saveScopedMemory: (target: MemoryTarget, content: string, revision: string, reason: string) => call<{ document: MemoryDocument }>("/api/memory", { method: "PUT", json: { ...target, content, revision, reason } }),
  bootstrap: () => call<Bootstrap>("/api/bootstrap"),
  models: (refresh = false) => call<{ models: ModelOption[] }>(`/api/models${refresh ? "?refresh=1" : ""}`),
  modelProviders: () => call<{ providers: ModelProviderStatus[] }>("/api/models/providers"),
    saveVisitorProvider: (input: { providerId: "nebius" | "tavily" | "typesafe"; apiKey: string } | { providerId: "browserbase"; apiKey: string; projectId?: string } | { providerId: "openai-compatible"; apiKey: string; baseURL: string; models: string[] }) => call<{ saved: { configured: true }; providers: ModelProviderStatus[] }>("/api/models/providers", { method: "POST", json: input }),
  verifyModelProvider: (id: "nebius" | "openai-compatible" | "ollama") => call<{ verification: { models: string[] } }>(`/api/models/providers/${id}/verify`, { method: "POST", json: {} }),
  modelUsage: (limit = 100) => call<{ usage: ModelUsageRecord[] }>(`/api/models/usage?limit=${encodeURIComponent(limit)}`),
  createBot: (input: BotInput) => call<{ bot: Bot }>("/api/bots", { method: "POST", json: input }),
  updateBot: (id: string, patch: Partial<BotInput>) => call<{ bot: Bot }>(`/api/bots/${id}`, { method: "PATCH", json: patch }),
  deleteBot: (id: string) => call(`/api/bots/${id}`, { method: "DELETE" }),
  generateFactoryAgent: (input: { description: string; generationMode: Exclude<AgentFactoryGenerationMode, "template"> }) =>
    call<{ draft: AgentFactoryDraft }>("/api/agent-factory/generate", { method: "POST", json: input }),
  createFactoryAgent: (draft: AgentFactoryDraft) =>
    call<{ bot: Bot }>("/api/agent-factory/create", { method: "POST", json: { draft } }),
  installWorkforceTemplates: () =>
    call<{ installed: string[]; alreadyInstalled: string[]; conflicts: Array<{ templateId: string; agentName: string }> }>("/api/agent-factory/templates/install", { method: "POST" }),
  getMemory: (id: string) => call<{ content: string; revision: string; path: string; limit: { lines: number; bytes: number } }>(`/api/bots/${id}/memory`),
  saveMemory: (id: string, content: string) => call<{ content: string }>(`/api/bots/${id}/memory`, { method: "PUT", json: { content } }),
  createRoom: (input: RoomInput) => call<{ room: Room }>("/api/rooms", { method: "POST", json: input }),
  updateRoom: (id: string, patch: Partial<RoomInput>) => call<{ room: Room }>(`/api/rooms/${id}`, { method: "PATCH", json: patch }),
  collaborationRooms: () => call<RoomInstallResult>("/api/rooms/templates/install", { method: "POST" }),
  collaborationHistory: (roomId: string) => call<{ sessions: CollaborationSession[] }>(`/api/rooms/${encodeURIComponent(roomId)}/collaborations`),
  collaborationPlan: (roomId: string, input: Omit<CollaborationDraft, "plan">) => call<{ draft: CollaborationDraft }>(`/api/rooms/${encodeURIComponent(roomId)}/collaborations/plan`, { method: "POST", json: input }),
  createCollaboration: (roomId: string, draft: CollaborationDraft) => call<{ session: CollaborationSession }>(`/api/rooms/${encodeURIComponent(roomId)}/collaborations`, { method: "POST", json: draft }),
  collaborationSession: (roomId: string, id: string) => call<{ session: CollaborationSession }>(`/api/rooms/${encodeURIComponent(roomId)}/collaborations/${encodeURIComponent(id)}`),
  collaborationAction: (roomId: string, id: string, input: { action: "start" | "advance" | "interrupt" | "resume" | "cancel" | "start-auto" | "pause-auto" | "begin-revision" } | { action: "discard-revision"; revisionToken: string } | { action: "continue"; draft: CollaborationDraft; revisionToken: string }) => call<{ session: CollaborationSession }>(`/api/rooms/${encodeURIComponent(roomId)}/collaborations/${encodeURIComponent(id)}`, { method: "POST", json: input }),
  deleteRoom: (id: string) => call(`/api/rooms/${id}`, { method: "DELETE" }),
  messages: (id: ConversationId) => call<{ messages: ChatMessage[]; running: string[] }>(`${conv(id)}/messages`),
  send: (id: ConversationId, text: string) => call<{ message: ChatMessage }>(`${conv(id)}/messages`, { method: "POST", json: { text } }),
  approve: (id: ConversationId, botId: string, toolCallId: string, approve: boolean) =>
    call(`${conv(id)}/approval`, { method: "POST", json: { botId, toolCallId, approve } }),
  answer: (id: ConversationId, botId: string, toolCallId: string, answer: string) =>
    call(`${conv(id)}/answer`, { method: "POST", json: { botId, toolCallId, answer } }),
  stop: (id: ConversationId) => call(`${conv(id)}/stop`, { method: "POST" }),
  clear: (id: ConversationId) => call(`${conv(id)}/clear`, { method: "POST" }),
  read: (id: ConversationId) => call(`${conv(id)}/read`, { method: "POST" }),
  connections: () => call<ConnectionsState>("/api/connections"),
  searchApps: (q: string) => call<{ apps: ComposioApp[] }>(`/api/connections/composio/search?q=${encodeURIComponent(q)}`),
  connectApp: (slug: string) => call<{ redirectUrl: string }>("/api/connections/composio/connect", { method: "POST", json: { slug } }),
  disconnectApp: (slug: string) => call("/api/connections/composio/disconnect", { method: "POST", json: { slug } }),
  connectionsChanged: () => call("/api/connections/changed", { method: "POST" }),
  addMcpServer: (input: { name: string; url: string; token?: string; headers?: Record<string, string> }) =>
    call<{ server: McpServer }>("/api/connections/mcp", { method: "POST", json: input }),
  removeMcpServer: (id: string) => call(`/api/connections/mcp/${id}`, { method: "DELETE" }),
  testMcpServer: (id: string) => call<{ tools: number }>(`/api/connections/mcp/${id}/test`, { method: "POST" }),
  executionRuns: (limit = 100, offset = 0, before?: { createdAt: string; id: string }) =>
    call<{ runs: ExecutionRun[] }>(`/api/execution-runs?limit=${encodeURIComponent(limit)}&offset=${encodeURIComponent(offset)}${before ? `&beforeCreatedAt=${encodeURIComponent(before.createdAt)}&beforeId=${encodeURIComponent(before.id)}` : ""}`),
  executionRun: (id: string) => call<{ run: ExecutionRun }>(`/api/execution-runs/${encodeURIComponent(id)}`),
  createExecutionRun: (input: CreateExecutionRunInput) => call<{ run: ExecutionRun }>("/api/execution-runs", { method: "POST", json: input }),
  planChiefOfStaff: (input: { instruction: string; planningMode: "mock" | "live"; agentIds?: string[] }) =>
    call<{ plan: ChiefOfStaffPlan }>("/api/chief-of-staff/plan", { method: "POST", json: input }),
  createChiefOfStaffRun: (input: CreateChiefOfStaffRunInput) =>
    call<{ run: ExecutionRun }>("/api/chief-of-staff/runs", { method: "POST", json: input }),
  startExecutionRun: (id: string) => call<{ run: ExecutionRun }>(`/api/execution-runs/${encodeURIComponent(id)}/start`, { method: "POST" }),
  cancelExecutionRun: (id: string) => call<{ run: ExecutionRun }>(`/api/execution-runs/${encodeURIComponent(id)}/cancel`, { method: "POST" }),
  approveExecutionTask: (runId: string, taskId: string) =>
    call<{ task: ExecutionTask }>(`/api/execution-runs/${encodeURIComponent(runId)}/tasks/${encodeURIComponent(taskId)}/approve`, { method: "POST" }),
  rejectExecutionTask: (runId: string, taskId: string) =>
    call<{ task: ExecutionTask }>(`/api/execution-runs/${encodeURIComponent(runId)}/tasks/${encodeURIComponent(taskId)}/reject`, { method: "POST" }),
  skills: () => call<{ skills: Array<{ id: string; label: string; description: string; implemented: boolean }> }>("/api/skills"),
  actions: (status?: string) => call<{ actions: ActionRequest[] }>(`/api/actions${status ? `?status=${encodeURIComponent(status)}` : ""}`),
  decideAction: (id: string, decision: "approve" | "reject" | "cancel") => call<{ action: ActionRequest }>(`/api/actions/${encodeURIComponent(id)}`, { method: "POST", json: { decision } }),
  executeAction: (id: string) => call<{ action: ActionRequest }>(`/api/actions/${encodeURIComponent(id)}`, { method: "POST", json: { execute: true } }),
  proposeAction: (input: { agentId: string; operation: string; arguments: unknown }) => call<{ action: ActionRequest }>("/api/actions", { method: "POST", json: input }),
  gmailVerify: () => call<{ result: { verified: boolean } }>("/api/integrations/gmail", { method: "POST", json: { operation: "verify", testMailbox: true } }),
  gmailPropose: (agentId: string, subject: string) => call<{ action: ActionRequest }>("/api/integrations/gmail", { method: "POST", json: { operation: "propose", agentId, subject, testMailbox: true } }),
  integrations: () => call<{ integrations: Array<{ id: string; name: string; status: string; operations: string[]; authentication: string; requiredPermissions: string; executionModes: string[]; resourceScope: string; lastError?: string; verifiedAt?: string }> }>("/api/integrations"),
  inspectGitHub: (input: { agentId: string; operation: "metadata" | "directory" | "file" | "issue" | "pull-request"; repository: string; path?: string; ref?: string; number?: number }) => call<{ result: unknown }>("/api/integrations/github", { method: "POST", json: input }),
  inspectMcpTools: (id: string) => call<{ tools: Array<{ name: string; description: string; inputSchema: unknown; annotations: unknown; enabled: boolean }> }>(`/api/integrations/mcp/${encodeURIComponent(id)}`),
  configureMcpReadTools: (id: string, tools: string[]) => call<{ enabled: string[] }>(`/api/integrations/mcp/${encodeURIComponent(id)}`, { method: "PATCH", json: { tools } }),
  invokeMcpReadTool: (id: string, input: { agentId: string; tool: string; input: unknown }) => call<{ integration: string; serverId: string; tool: string; result: unknown }>(`/api/integrations/mcp/${encodeURIComponent(id)}`, { method: "POST", json: input }),
  scheduledWorkflows: () => call<{ workflows: ScheduledWorkflow[] }>("/api/scheduled-workflows"),
  scheduledWorkflow: (id: string) => call<{ workflow: ScheduledWorkflow; occurrences: ScheduledWorkflowOccurrence[] }>(`/api/scheduled-workflows/${encodeURIComponent(id)}`),
  createScheduledWorkflow: (input: CreateScheduledWorkflowInput) => call<{ workflow: ScheduledWorkflow }>("/api/scheduled-workflows", { method: "POST", json: input }),
  updateScheduledWorkflow: (id: string, input: Partial<CreateScheduledWorkflowInput & { active: boolean }>) => call<{ workflow: ScheduledWorkflow }>(`/api/scheduled-workflows/${encodeURIComponent(id)}`, { method: "PATCH", json: input }),
  runScheduledWorkflow: (id: string) => call<{ occurrence: ScheduledWorkflowOccurrence }>(`/api/scheduled-workflows/${encodeURIComponent(id)}/run`, { method: "POST" }),
};
