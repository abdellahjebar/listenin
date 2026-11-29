import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { SessionStore } from '../../core/session/session-store';

/** Son propre identifiant mène à « Mon profil », où l'on peut le modifier. */
export const notSelfGuard: CanActivateFn = (route) =>
  route.paramMap.get('id') === inject(SessionStore).currentMember()?.id
    ? inject(Router).createUrlTree(['/profil'])
    : true;
