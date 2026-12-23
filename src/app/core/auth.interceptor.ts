import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { API_BASE_URL } from './config';

/**
 * Sends the bearer token on every API call, and signs the user out when the API
 * says the token is no longer valid (401 on anything except the login call).
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const token = auth.token();
  const isApiCall = request.url.startsWith(API_BASE_URL);
  const isLogin = request.url.endsWith('/api/auth/login');

  // ngrok's free tier answers a GET that carries a browser User-Agent with its own
  // warning page instead of proxying the request, which the app sees as a failed call.
  // This header asks it to pass the request through. It is harmless on any other host,
  // and it lives here so every call gets it in one place.
  const headers: Record<string, string> = { 'ngrok-skip-browser-warning': 'true' };
  if (token && isApiCall) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const authorised = request.clone({ setHeaders: headers });

  return next(authorised).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401 && isApiCall && !isLogin) {
        auth.signOut();
      }

      return throwError(() => error);
    })
  );
};
