import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, firstValueFrom, map, of } from 'rxjs';
import { AuthSessionService } from './auth-session.service';
import { HotelApiService } from './hotel-api.service';

function restoreSession(returnUrl: string) {
  const session = inject(AuthSessionService);
  const router = inject(Router);
  const api = inject(HotelApiService);

  if (session.isAuthenticated) return true;

  return firstValueFrom(api.refresh().pipe(
    map(response => {
      session.setSession(response.data);
      return true;
    }),
    catchError(() =>
      of(router.createUrlTree(['/login'], {
        queryParams: { returnUrl }
      }))
    )
  ));
}

export const roleGuard: CanActivateFn = (route, state) => {
  const session = inject(AuthSessionService);
  const router = inject(Router);

  const checkRole = () => {
    if (!session.isAuthenticated) {
      return router.createUrlTree(['/login'], {
        queryParams: { returnUrl: state.url }
      });
    }

    const allowedRoles = route.data['roles'] as string[] | undefined;

    if (!allowedRoles?.length) return true;

    const userRoles = (session.currentUser?.roles ?? [])
      .map(role => role.toLowerCase());

    const hasPermission = allowedRoles.some(role =>
      userRoles.includes(role.toLowerCase())
    );

    return hasPermission ? true : router.createUrlTree(['/']);
  };

  const restoration = restoreSession(state.url);

  if (restoration === true) return checkRole();

  return Promise.resolve(restoration).then(result =>
    result === true ? checkRole() : result
  );
};
