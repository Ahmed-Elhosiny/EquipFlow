import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './config';
import {
  AddSafetyPrerequisiteBody,
  AgentRun,
  AnalyzeResponse,
  BudgetIncreaseRequest,
  Conversation,
  Machine,
  ConversationSummary,
  BudgetSummary,
  UserBudget,
  PagedWorkOrders,
  PendingBudgetIncrease,
  RunHistory,
  CreateWorkOrderBody,
  DocumentChunk,
  DocumentSummary,
  Equipment,
  FleetWorkOrderQuery,
  EquipmentMaintenance,
  IngestDocumentResult,
  CreatedUser,
  CrewMember,
  CreateUserBody,
  SearchResponse,
  WorkOrder
} from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly base = API_BASE_URL;

  // --- Grounded retrieval -------------------------------------------------

  /**
   * Searches the corpus. `recordHistory` writes the question and the quoted passage into the
   * caller's earlier conversations; only the answer screen sets it, so the diagnose screen's
   * passage lookups never fill the list.
   */
  search(queryText: string, topK = 10, recordHistory = false): Observable<SearchResponse> {
    return this.http.post<SearchResponse>(`${this.base}/api/search`, { queryText, topK, recordHistory });
  }

  documents(): Observable<DocumentSummary[]> {
    return this.http.get<DocumentSummary[]>(`${this.base}/api/documents`);
  }

  /** One document, as GET /api/documents/{id} returns it. */
  document(id: string): Observable<DocumentSummary> {
    return this.http.get<DocumentSummary>(`${this.base}/api/documents/${id}`);
  }

  /** Manager only: removes the document and its passages. */
  deleteDocument(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/api/documents/${id}`);
  }

  /** A document's passages in the API's reading order. Empty while it is still being processed. */
  documentChunks(id: string): Observable<DocumentChunk[]> {
    return this.http.get<DocumentChunk[]>(`${this.base}/api/documents/${id}/chunks`);
  }

  /** Uploads one manual. Multipart form; the API accepts .pdf and .docx (manager only). */
  ingestDocument(body: FormData): Observable<IngestDocumentResult> {
    return this.http.post<IngestDocumentResult>(`${this.base}/api/documents`, body);
  }

  equipment(): Observable<Equipment[]> {
    return this.http.get<Equipment[]>(`${this.base}/api/equipment`);
  }

  equipmentDetail(id: string): Observable<Equipment> {
    return this.http.get<Equipment>(`${this.base}/api/equipment/${id}`);
  }

  equipmentMaintenance(id: string): Observable<EquipmentMaintenance[]> {
    return this.http.get<EquipmentMaintenance[]>(`${this.base}/api/equipment/${id}/maintenance`);
  }

  // --- Work orders --------------------------------------------------------

  myWorkOrders(): Observable<WorkOrder[]> {
    return this.http.get<WorkOrder[]>(`${this.base}/api/workorders`);
  }

  pendingApprovals(): Observable<WorkOrder[]> {
    return this.http.get<WorkOrder[]>(`${this.base}/api/workorders/pending-approvals`);
  }

  workOrder(id: string): Observable<WorkOrder> {
    return this.http.get<WorkOrder>(`${this.base}/api/workorders/${id}`);
  }

  createWorkOrder(body: CreateWorkOrderBody): Observable<string> {
    return this.http.post(`${this.base}/api/workorders`, body, { responseType: 'text' });
  }

  addSafetyPrerequisite(workOrderId: string, body: AddSafetyPrerequisiteBody): Observable<void> {
    return this.http.post<void>(`${this.base}/api/workorders/${workOrderId}/safety`, body);
  }

  completeSafetyPrerequisite(
    workOrderId: string,
    prerequisiteId: string,
    completionNote: string | null
  ): Observable<void> {
    return this.http.post<void>(
      `${this.base}/api/workorders/${workOrderId}/safety/${prerequisiteId}/complete`,
      { completionNote }
    );
  }

  submitWorkOrder(workOrderId: string): Observable<void> {
    return this.http.post<void>(`${this.base}/api/workorders/${workOrderId}/submit`, {});
  }

  approveWorkOrder(workOrderId: string, comment: string | null): Observable<void> {
    return this.http.post<void>(`${this.base}/api/workorders/${workOrderId}/approve`, { comment });
  }

  rejectWorkOrder(workOrderId: string, comment: string | null): Observable<void> {
    return this.http.post<void>(`${this.base}/api/workorders/${workOrderId}/reject`, { comment });
  }

  editAndApproveWorkOrder(
    workOrderId: string,
    changes: {
      comment?: string | null;
      title?: string | null;
      symptom?: string | null;
      equipmentName?: string | null;
      equipmentAssetNumber?: string | null;
      manualRevision?: string | null;
      location?: string | null;
    }
  ): Observable<void> {
    return this.http.post<void>(`${this.base}/api/workorders/${workOrderId}/edit-and-approve`, changes);
  }

  dispatchWorkOrder(workOrderId: string): Observable<void> {
    return this.http.post<void>(`${this.base}/api/workorders/${workOrderId}/dispatch`, {});
  }

  // --- Cost governor ------------------------------------------------------

  myBudget(): Observable<BudgetSummary> {
    return this.http.get<BudgetSummary>(`${this.base}/api/budget/me`);
  }

  /** The caller's own run spend history (cost governor). */
  spend(): Observable<RunHistory[]> {
    return this.http.get<RunHistory[]>(`${this.base}/api/cost/spend`);
  }

  /** Manager only: every person's allowance, with what each has spent. The crew table's source. */
  allBudgets(): Observable<UserBudget[]> {
    return this.http.get<UserBudget[]>(`${this.base}/api/budgets`);
  }

  /** Manager: set one person's limit to an absolute amount. */
  setBudgetLimit(userId: string, limitAmount: number): Observable<UserBudget> {
    return this.http.put<UserBudget>(`${this.base}/api/budgets/${userId}`, { limitAmount });
  }

  // --- Allowance increase requests -----------------------------------------

  requestBudgetIncrease(amount: number, reason: string): Observable<{ requestId: string }> {
    return this.http.post<{ requestId: string }>(`${this.base}/api/budgets/me/increase-request`, {
      amount,
      reason
    });
  }

  myBudgetRequests(): Observable<BudgetIncreaseRequest[]> {
    return this.http.get<BudgetIncreaseRequest[]>(`${this.base}/api/budgets/me/increase-requests`);
  }

  pendingBudgetRequests(): Observable<PendingBudgetIncrease[]> {
    return this.http.get<PendingBudgetIncrease[]>(`${this.base}/api/budgets/increase-requests/pending`);
  }

  reviewBudgetRequest(id: string, isApproved: boolean): Observable<void> {
    return this.http.post<void>(`${this.base}/api/budgets/increase-requests/${id}/review`, { isApproved });
  }

  // --- Accounts -----------------------------------------------------------

  /** The crew list, inactive logins included, active first. Manager only. */
  /** Creates a login. The API answers 409 for a duplicate username. */
  users(): Observable<CrewMember[]> {
    return this.http.get<CrewMember[]>(`${this.base}/api/users`);
  }

  createUser(body: CreateUserBody): Observable<CreatedUser> {
    return this.http.post<CreatedUser>(`${this.base}/api/users`, body);
  }

  /** Takes a login out of service. Reversible, and always allowed to the manager. */
  deactivateUser(id: string): Observable<void> {
    return this.http.post<void>(`${this.base}/api/users/${id}/deactivate`, {});
  }

  /** Puts a deactivated login back into service. */
  reactivateUser(id: string): Observable<void> {
    return this.http.post<void>(`${this.base}/api/users/${id}/reactivate`, {});
  }

  /**
   * Deletes a login outright. The API refuses with 409 and a `detail` naming what is attached
   * when the account has any history, which is why deactivate is the default in the UI.
   */
  removeUser(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/api/users/${id}`);
  }

  // --- Machines ------------------------------------------------------------

  /** Every machine the plant knows about, with how many documents cover it. */
  machines(): Observable<Machine[]> {
    return this.http.get<Machine[]>(`${this.base}/api/machines`);
  }

  /** Adds a machine to the registry. The Manager alone; the API refuses every other role. */
  registerMachine(body: { tag: string; name: string | null; line: string | null; type: string | null }): Observable<Machine> {
    return this.http.post<Machine>(`${this.base}/api/machines`, body);
  }

  // --- Conversations -------------------------------------------------------

  /** The signed-in user's earlier conversations, newest first. */
  conversations(): Observable<ConversationSummary[]> {
    return this.http.get<ConversationSummary[]>(`${this.base}/api/conversations`);
  }

  /** One conversation with its messages, oldest first. */
  conversation(id: string): Observable<Conversation> {
    return this.http.get<Conversation>(`${this.base}/api/conversations/${id}`);
  }

  // --- Agentic workflow ---------------------------------------------------

  /**
   * Runs the three-agent workflow. The client supplies the correlation id, which the
   * API uses as the run id, so the recorded run can be fetched afterwards.
   */
  analyze(symptomDescription: string, equipmentIdHint: string | null, runId: string): Observable<AnalyzeResponse> {
    const headers = new HttpHeaders({ 'X-Correlation-Id': runId });
    return this.http.post<AnalyzeResponse>(
      `${this.base}/api/ai/analyze`,
      { symptomDescription, equipmentIdHint },
      { headers }
    );
  }

  /** Every user's work orders, filtered and paged by the API. Manager and Supervisor only. */
  fleetWorkOrders(query: FleetWorkOrderQuery): Observable<PagedWorkOrders> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && `${value}`.length > 0) {
        params = params.set(key, `${value}`);
      }
    }
    return this.http.get<PagedWorkOrders>(`${this.base}/api/workorders/fleet`, { params });
  }

  /** Supervisor only. The API answers 409 with a sentence when the state does not allow it. */
  cancelWorkOrder(id: string, comment: string | null): Observable<void> {
    return this.http.post<void>(`${this.base}/api/workorders/${id}/cancel`, { comment });
  }

  agentRun(runId: string): Observable<AgentRun> {
    return this.http.get<AgentRun>(`${this.base}/api/runs/${runId}`);
  }
}

/**
 * The line the sign-in form shows. A 401 on the login call means the username and password did
 * not match an account; it is a credential failure, not a session that ended. Every other failure
 * falls through to describeError, so a real 401 elsewhere still reads as an expired session.
 */
export function describeSignInError(error: unknown): string {
  if (error instanceof HttpErrorResponse && error.status === 401) {
    return 'That username and password do not match an account. Check them and try again.';
  }

  return describeError(error);
}

/** Turns an HttpErrorResponse into one readable line for the UI. */
export function describeError(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'Something went wrong. Please try again.';
  }

  if (error.status === 0) {
    return 'Unable to connect right now. Check your connection and try again.';
  }

  if (error.status === 401) {
    return 'Your sign-in has expired. Please sign in again.';
  }

  if (error.status === 403) {
    return 'You do not have permission to do that.';
  }

  if (error.status === 402) {
    return "This month's allowance for maintenance help is used up. It renews on the first of the month.";
  }

  if (error.status === 400) {
    return 'Please check the information and try again.';
  }

  if (error.status === 404) {
    return 'We could not find what you were looking for. Refresh and try again.';
  }

  if (error.status === 409) {
    return readProblemSentence(error) ?? 'This work order has changed. Refresh and try again.';
  }

  if (error.status === 413) {
    return 'That file is too large for the API to accept.';
  }

  if (error.status === 422) {
    return 'The document could not be read. Check that it is a text-based PDF or DOCX and try again.';
  }

  if (error.status === 429) {
    return 'Too many assistance attempts. Wait a moment, then try again.';
  }

  if (error.status === 503) {
    return (
      readProblemDetail(error) ??
      'The model provider did not answer, so the diagnosis did not run. Nothing was analysed and no allowance was spent.'
    );
  }

  return 'We could not complete that action. Please try again. If the problem continues, contact your manager.';
}

/** Reads the `detail` sentence a problem document carries, or null when it carries none. */
export function readProblemDetail(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }

  const body = error.error as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') {
    return null;
  }

  const detail = body['detail'];
  if (typeof detail !== 'string') {
    return null;
  }

  const trimmed = detail.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Reads the sentence a 409 carries. The cancel route answers with the message itself rather than a
 * problem document, so a bare string body is read before falling back to `detail`.
 */
export function readProblemSentence(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }

  if (typeof error.error === 'string') {
    const text = error.error.trim();
    if (text.length > 0) {
      return text;
    }
  }

  return readProblemDetail(error);
}

/** Reads a 402 body into the structured refusal the API defines. */
export function readBudgetRefusal(error: unknown) {
  if (!(error instanceof HttpErrorResponse) || error.status !== 402) {
    return null;
  }

  const body = error.error as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') {
    return null;
  }

  return {
    type: String(body['type'] ?? 'budget_exhausted'),
    remaining_budget_usd: Number(body['remaining_budget_usd'] ?? 0),
    estimated_cost_usd: Number(body['estimated_cost_usd'] ?? 0),
    options: Array.isArray(body['options']) ? (body['options'] as string[]) : []
  };
}
