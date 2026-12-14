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
}

export interface SafetyPrerequisite {
  id: string;
  description: string;
  isMandatory: boolean;
  sortOrder: number;
  createdAtUtc: string;
  completedAtUtc: string | null;
  completedBy: string | null;
  completionNote: string | null;
}

export interface ApprovalAction {
  id: string;
  actionType: ApprovalActionType;
  actorUserId: string;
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

export interface RunHistory {
  runId: string;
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

export interface AllowanceRequest {
  id: string;
  requestedAmount: number;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  createdAt: string;
  reviewedAt: string | null;
}

export interface AllowanceRequestSummary {
  id: string;
  userId: string;
  requestedAmount: number;
  reason: string;
  createdAt: string;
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

export interface DiagnosticStep {
  description: string;
  evidenceChunkId: string | null;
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

export interface ChatCitation {
  documentTitle: string;
  section: string | null;
  page: number | null;
}

export interface ChatAnswer {
  conversationId: string;
  answer: string;
  citations: ChatCitation[];
  isRefusal?: boolean;
  refusalReason?: string | null;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
  citations?: ChatCitation[];
}

export interface ConversationMessage {
  id: string;
  role: string;
  content: string;
  metadata: string | null;
  createdAtUtc: string;
}

export interface ConversationDetail {
  id: string;
  title: string;
  userId: string;
  createdAtUtc: string;
  updatedAtUtc: string;
  messages: ConversationMessage[];
}

export interface ConversationSummary {
  id: string;
  title: string;
  updatedAtUtc: string;
  messageCount: number;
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
}
