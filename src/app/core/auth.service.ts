import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { API_BASE_URL } from './config';
import { isExpired, decodeJwt, readRole, readUserId, readUsername, TokenClaims } from './jwt';
import { LoginResponse, Role } from './models';

const STORAGE_KEY = 'equipflow.token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly tokenSignal = signal<string | null>(readStoredToken());

  readonly token = this.tokenSignal.asReadonly();
  readonly claims = computed<TokenClaims | null>(() => {
    const token = this.tokenSignal();
    return token ? decodeJwt(token) : null;
  });

  readonly role = computed<Role | null>(() => readRole(this.claims()));
  readonly username = computed(() => readUsername(this.claims()));
  readonly userId = computed(() => readUserId(this.claims()));
  readonly isAuthenticated = computed(() => {
    const token = this.tokenSignal();
    return !!token && !isExpired(this.claims());
  });

  /**
   * The tools belong to the crew and the supervisor: technician, engineer and supervisor.
   * The manager runs accounts, allowance and the machine registry, and uses none of them.
   */
  readonly canUseAi = computed(() => {
    const role = this.role();
    return role === 'Technician' || role === 'Engineer' || role === 'Supervisor';
  });

  /** Raising a work order is the crew's job, not the supervisor's. */
  readonly canRaiseWorkOrder = computed(() => {
    const role = this.role();
    return role === 'Technician' || role === 'Engineer';
  });

  /** Diagnose drafts the fix the crew carries out, so it is the crew's. The supervisor keeps Ask. */
  readonly canDiagnose = computed(() => {
    const role = this.role();
    return role === 'Technician' || role === 'Engineer';
  });

  /** The engineer signs the work off; the supervisor decides what happens to it next. */
  readonly canApproveWorkOrder = computed(() => this.role() === 'Engineer');

  readonly canRunCrew = computed(() => this.role() === 'Supervisor');

  readonly isSupervisor = computed(() => this.role() === 'Supervisor');

  readonly isManager = computed(() => this.role() === 'Manager');

  /** A manager has no tools and no work orders, so the machine registry is the page that is not empty. */
  readonly landingRoute = computed(() => {
    if (this.canUseAi()) {
      return '/ask';
    }
    return this.isManager() ? '/machines' : '/work-orders';
  });

  login(username: string, password: string): Observable<LoginResponse> {
    return this.http
      .post<LoginResponse>(`${API_BASE_URL}/api/auth/login`, { username, password })
      .pipe(tap((response) => this.storeToken(response.token)));
  }

  signOut(navigate = true): void {
    localStorage.removeItem(STORAGE_KEY);
    this.tokenSignal.set(null);
    if (navigate) {
      void this.router.navigate(['/login']);
    }
  }

  private storeToken(token: string): void {
    localStorage.setItem(STORAGE_KEY, token);
    this.tokenSignal.set(token);
  }
}

function readStoredToken(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}
