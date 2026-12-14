import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './config';
import {
  AddSafetyPrerequisiteBody,
  AllowanceRequest,
  AllowanceRequestSummary,
  AgentRun,
  AnalyzeResponse,
  BudgetSummary,
  ChatAnswer,
  ConversationSummary,
  CreateWorkOrderBody,
  DocumentSummary,
  EquipmentMaintenance,
  Equipment,
  SearchResponse,
  WorkOrder
} from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly base = API_BASE_URL;

  // --- Grounded retrieval -------------------------------------------------

  search(queryText: string, topK = 10): Observable<SearchResponse> {
    return this.http.post<SearchResponse>(`${this.base}/api/search`, { queryText, topK });
  }

  documents(): Observable<DocumentSummary[]> {
    return this.http.get<DocumentSummary[]>(`${this.base}/api/documents`);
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

  pendingAllowanceRequests(): Observable<AllowanceRequestSummary[]> {
    return this.http.get<AllowanceRequestSummary[]>(`${this.base}/api/budgets/increase-requests/pending`);
  }

  reviewAllowanceRequest(id: string, isApproved: boolean): Observable<void> {
    return this.http.post<void>(`${this.base}/api/budgets/increase-requests/${id}/review`, { isApproved });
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

  requestAllowance(amount: number, reason: string): Observable<void> {
    return this.http.post<void>(`${this.base}/api/budgets/me/increase-request`, { amount, reason });
  }

  myAllowanceRequests(): Observable<AllowanceRequest[]> {
    return this.http.get<AllowanceRequest[]>(`${this.base}/api/budgets/me/increase-requests`);
  }

  // --- Chat ---------------------------------------------------------------

  askManualQuestion(question: string, conversationId?: string): Observable<ChatAnswer> {
    return this.http.post<ChatAnswer>(`${this.base}/api/chat/ask`, {
      question,
      conversationId: conversationId ?? null
    });
  }

  /** shortcut: loose return type, no screen reads the detail yet; type it when one does. */
  getConversation(id: string): Observable<unknown> {
    return this.http.get<unknown>(`${this.base}/api/conversations/${id}`);
  }

  listConversations(): Observable<ConversationSummary[]> {
    return this.http.get<ConversationSummary[]>(`${this.base}/api/conversations`);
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

  agentRun(runId: string): Observable<AgentRun> {
    return this.http.get<AgentRun>(`${this.base}/api/runs/${runId}`);
  }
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
    return 'This work order has changed. Refresh and try again.';
  }

  if (error.status === 429) {
    return 'Too many assistance attempts. Wait a moment, then try again.';
  }

  if (error.status === 503) {
    return 'Maintenance services are temporarily unavailable. Try again shortly.';
  }

  return 'We could not complete that action. Please try again. If the problem continues, contact your supervisor.';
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
