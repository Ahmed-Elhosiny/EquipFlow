export type Role = 'Technician' | 'Engineer' | 'Manager' | 'Supervisor';

export type WorkOrderStatus = 'Draft' | 'PendingApproval' | 'Approved' | 'Rejected' | 'Dispatched' | 'Cancelled';

export type ApprovalActionType = 'Submitted' | 'Approved' | 'Rejected' | 'EditedAndApproved' | 'Dispatched' | 'Cancelled';

export interface LoginResponse {
  token: string;
  expiresAt: string;
}

export interface Citation {
  documentId: string;
  documentTitle: string;
  page: number | null;
  section: string | null;
}

export interface SearchResult {
  chunkId: string;
  documentId: string;
  content: string;
  score: number;
  rank: number;
  citation: Citation;
}

export interface SearchResponse {
  results: SearchResult[];
  isRefusal: boolean;
  refusalReason: string | null;
  /**
   * A short answer written from the retrieved passage, or null when there is none.
   *
   * Null is normal: the summary is skipped when the budget refuses it, and a refusal has no
   * summary at all. The page must read the same either way, so nothing is reserved for it.
   */
  summary?: string | null;
  /**
   * The conversation this question was recorded in.
   *
   * Present only when the caller asked for history, which only the answer screen does. The page
   * uses it to refresh the list underneath, so the question just asked appears there without a
   * page reload.
   */
  conversationId?: string | null;
}

export interface SafetyPrerequisite {
  id: string;
  description: string;
  isMandatory: boolean;
  sortOrder: number;
  createdAtUtc: string;
  completedAtUtc: string | null;
  completedBy: string | null;
  /** The account that completed the step, or null when the id no longer resolves. */
  completedByUsername?: string | null;
  completionNote: string | null;
}

export interface ApprovalAction {
  id: string;
  actionType: ApprovalActionType;
  actorUserId: string;
  /** The account that acted, or null when the id no longer resolves to an account. */
  actorUsername?: string | null;
  comment: string | null;
  occurredAtUtc: string;
}

export interface WorkOrder {
  id: string;
  title: string;
  symptom: string;
  equipmentName: string;
  equipmentAssetNumber: string | null;
  manualRevision: string | null;
  location: string | null;
  status: WorkOrderStatus;
  createdBy: string;
  /** The raiser's username, or null when that account no longer resolves. */
  createdByUsername?: string | null;
  /** The raiser's role, which decides who approves. */
  createdByRole?: string | null;
  createdAtUtc: string;
  updatedAtUtc: string;
  decisionBy: string | null;
  decisionAtUtc: string | null;
  decisionComment: string | null;
  safetyPrerequisites: SafetyPrerequisite[];
  approvalActions: ApprovalAction[];
}

export interface EquipmentMaintenance {
  workOrderId: string;
  title: string;
  symptom: string;
  status: WorkOrderStatus;
  createdAtUtc: string;
  decisionComment: string | null;
}

export interface PagedWorkOrders {
  items: WorkOrder[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface FleetWorkOrderQuery {
  status?: string;
  equipment?: string;
  createdBy?: string;
  createdFrom?: string;
  createdTo?: string;
  decidedBy?: string;
  page?: number;
  pageSize?: number;
}

export interface CreateWorkOrderBody {
  title: string;
  symptom: string;
  equipmentName: string;
  equipmentAssetNumber?: string | null;
  manualRevision?: string | null;
  location?: string | null;
}

export interface AddSafetyPrerequisiteBody {
  description: string;
  isMandatory: boolean;
  sortOrder: number;
}

export interface BudgetIncreaseRequest {
  id: string;
  requestedAmount: number;
  reason: string;
  /** "Pending", "Approved" or "Rejected", as the API serialises the enum. */
  status: string;
  createdAt: string;
  reviewedAt: string | null;
}

export interface PendingBudgetIncrease {
  id: string;
  userId: string;
  /** Present once the API adds it; until then the screen falls back to the short id. */
  username?: string | null;
  requestedAmount: number;
  reason: string;
  createdAt: string;
}

export interface RunHistory {
  runId: string;
  /**
   * The agent run this spend belongs to. Null on rows written before the API recorded it, and on
   * spend no agent run produced: that means "not recorded", and must never be shown as zero.
   */
  agentRunId?: string | null;
  timestamp: string;
  agentName: string;
  estimatedCost: number;
  actualCost: number;
  status: string;
}

export interface BudgetSummary {
  userId: string;
  totalBudget: number;
  consumed: number;
  reserved: number;
  available: number;
  recentRuns: RunHistory[];
}

/** Body of the HTTP 402 response (snake_case on the wire, by design in the API). */
export interface BudgetRefusal {
  type: string;
  remaining_budget_usd: number;
  estimated_cost_usd: number;
  options: string[];
}

export interface WorkOrderDraft {
  title: string;
  description: string;
  requiredParts: string[];
  priority: string;
  workOrderId: string | null;
  summary: string | null;
  estimatedCost: number;
}

export interface StepEvidence {
  documentTitle: string;
  section: string | null;
  page: number | null;
  content: string;
}

export interface DiagnosticStep {
  description: string;
  evidenceChunkId: string | null;
  /**
   * The passage the server resolved for this step, or an explicit null when it resolved none.
   * Absent entirely on older API builds, which is why the client still has a fallback lookup.
   */
  evidence?: StepEvidence | null;
}

export interface PlannedSafetyPrerequisite {
  description: string;
  isMandatory: boolean;
}

export interface DiagnosticPlan {
  steps: DiagnosticStep[];
  safetyPrerequisites: PlannedSafetyPrerequisite[];
  reasoning: string;
}

export interface FallbackCitation {
  documentId: string;
  chunkId: string;
  section: string | null;
  page: number | null;
  score: number;
}

export interface AnalyzeResponse {
  status: string;
  draft: WorkOrderDraft | null;
  diagnosticPlan: DiagnosticPlan | null;
  errorMessage: string | null;
  reasonCode: string | null;
  estimatedCost: number | null;
  remainingBudget: number | null;
  cachedResponse: string | null;
  fallbackCitations: FallbackCitation[] | null;
}

export interface AgentEvent {
  eventType: string;
  timestamp: string;
  agentName: string;
  payload: unknown;
  success: boolean | null;
}

export interface AgentRun {
  correlationId: string;
  status: string | null;
  startedAt: string;
  endedAt: string | null;
  events: AgentEvent[];
  totalCostUsd: number;
}

export interface Equipment {
  id: string;
  name: string;
  serialNumber: string | null;
  line: string | null;
}

export interface Machine {
  tag: string;
  name: string;
  line: string | null;
  type: string | null;
  documentCount: number;
  source: 'registered' | 'corpus' | string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  updatedAtUtc: string;
  messageCount: number;
}

export interface ConversationMessage {
  id: string;
  role: string;
  content: string;
  metadata: string | null;
  createdAtUtc: string;
}

export interface Conversation {
  id: string;
  title: string;
  userId: string;
  createdAtUtc: string;
  updatedAtUtc: string;
  messages: ConversationMessage[];
}

export interface CrewMember {
  id: string;
  username: string;
  role: string;
  isActive: boolean;
  /** How many rows name the account. Zero means a hard delete would be allowed. */
  attachedCount: number;
  /** Whether the API would let this account be deleted right now. */
  canBeDeleted: boolean;
}

export interface DocumentSummary {
  id: string;
  title: string;
  type: string;
  status: string;
  source: string;
  section: string;
  version: string;
  format: string;
  createdAt: string;
  /** The machine the document is filed under, read from its chunks. Null when it is plant-wide. */
  equipment: string | null;
  /** The line the document is filed under. Null for all lines. */
  productionLine: string | null;
}

/**
 * One passage of a document, as GET /api/documents/{id}/chunks returns it.
 *
 * The API orders them by page then section, which is the reading order; the screen keeps
 * that order rather than sorting again. A DOCX carries no pagination, so page is null there,
 * and a document ingested before sections and pages were recorded has null pages throughout.
 */
export interface DocumentChunk {
  id: string;
  section: string | null;
  page: number | null;
  content: string;
}

/** What PUT /api/budgets/{userId} answers with: the limit now in force, not the caller's own summary. */
export interface UserBudget {
  userId: string;
  totalLimit: number;
  consumed: number;
  reserved: number;
  available: number;
}

/** Mirrors EquipFlow.Domain.Enums.DocumentType. */
export type DocumentType =
  | 'EquipmentManual'
  | 'MaintenanceGuide'
  | 'TroubleshootingGuide'
  | 'SafetyProcedure'
  | 'SOP'
  | 'MaintenanceReport';

export interface IngestDocumentResult {
  id: string;
}

export type AccountRole = Role;

export interface CreateUserBody {
  username: string;
  password: string;
  role: AccountRole;
}

export interface CreatedUser {
  id: string;
  username: string;
  role: AccountRole;
}
