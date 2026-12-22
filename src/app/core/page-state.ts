import { Injectable, inject } from '@angular/core';
import { AuthService } from './auth.service';

/**
 * State that outlives the page component: the last diagnosis and the last answer stay put when
 * someone switches tabs and comes back, because the router destroys the page and an in-memory
 * signal goes with it. sessionStorage is the right scope: it survives navigation and a reload in
 * the same tab, and it goes when the tab does. Each key is scoped to the signed-in user so two
 * people on one browser never read each other's work.
 */
@Injectable({ providedIn: 'root' })
export class PageState {
  private readonly auth = inject(AuthService);

  read<T>(key: string): T | null {
    try {
      const raw = sessionStorage.getItem(this.storageKey(key));
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  write<T>(key: string, value: T | null): void {
    try {
      if (value === null) {
        sessionStorage.removeItem(this.storageKey(key));
      } else {
        sessionStorage.setItem(this.storageKey(key), JSON.stringify(value));
      }
    } catch {
      // A full or blocked session store costs the convenience, never the page.
    }
  }

  clear(key: string): void {
    this.write(key, null);
  }

  private storageKey(key: string): string {
    return `equipflow.page.${this.auth.userId() ?? 'anonymous'}.${key}`;
  }
}
