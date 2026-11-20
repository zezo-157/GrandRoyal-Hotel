import { inject } from '@angular/core';
import { HttpInterceptorFn } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { AuthSessionService } from './auth-session.service';

/** Adds the short-lived in-memory access token only to this application's API requests. */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const token = inject(AuthSessionService).accessToken;
  const apiUrl = environment.apiUrl.replace(/\/$/, '');
  const isApiRequest = request.url.startsWith(apiUrl);
  if (!token || !isApiRequest) return next(request);
  return next(request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }));
};
