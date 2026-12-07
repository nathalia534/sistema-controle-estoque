import { inject } from '@angular/core';
import { Router } from '@angular/router';

import { AuthService } from './auth.service';

export function authGuard() {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.usuario() ? true : router.parseUrl('/login');
}

export function adminGuard() {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.usuario()) return router.parseUrl('/login');
  return auth.administrador() ? true : router.parseUrl('/');
}

export function guestGuard() {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.usuario() ? router.parseUrl('/') : true;
}
