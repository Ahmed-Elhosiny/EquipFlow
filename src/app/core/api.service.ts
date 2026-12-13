import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './config';
import {
  AddSafetyPrerequisiteBody,
  AgentRun,
  AnalyzeResponse,
  BudgetSummary,
  CreateWorkOrderBody,
  DocumentSummary,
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
    return 'Something went wrong. Check the browser console for details.';
  }

  if (error.status === 0) {
    return `Could not reach the API at ${API_BASE_URL}. Is the WebApi running (dotnet run)?`;
  }

  const body: unknown = error.error;
  if (typeof body === 'string' && body.trim().length > 0) {
    return body.trim();
  }

  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>;
    for (const key of ['detail', 'message', 'title', 'error']) {
      const value = record[key];
      if (typeof value === 'string' && value.trim().length > 0) {
        return value.trim();
      }
    }
  }

  if (error.status === 401) {
    return 'Your session expired. Sign in again.';
  }

  if (error.status === 403) {
    return 'This role is not allowed to perform that action.';
  }

  if (error.status === 429) {
    return 'Rate limit reached (10 AI calls per minute). Wait a moment and try again.';
  }

  return `Request failed (${error.status} ${error.statusText || 'error'}).`;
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
