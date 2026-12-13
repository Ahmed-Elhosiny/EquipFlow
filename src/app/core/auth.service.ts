import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { API_BASE_URL, DEMO_ACCOUNTS, DEMO_PASSWORD } from './config';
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

  /** Technician, Engineer and Manager may use search, analyze and create work orders. Supervisor may not. */
  readonly canUseAi = computed(() => {
    const role = this.role();
    return role === 'Technician' || role === 'Engineer' || role === 'Manager';
  });

  readonly isSupervisor = computed(() => this.role() === 'Supervisor');

  readonly landingRoute = computed(() => (this.canUseAi() ? '/ask' : '/work-orders'));

  login(username: string, password: string): Observable<LoginResponse> {
    return this.http
      .post<LoginResponse>(`${API_BASE_URL}/api/auth/login`, { username, password })
      .pipe(tap((response) => this.storeToken(response.token)));
  }

  /** Re-authenticates as another seeded demo user. Used by the role switcher. */
  switchRole(username: string): Observable<LoginResponse> {
    return this.login(username, DEMO_PASSWORD);
  }

  accountForRole(role: Role | null) {
    return DEMO_ACCOUNTS.find((account) => account.role === role) ?? null;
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
