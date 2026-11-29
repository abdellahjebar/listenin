import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideEnvironmentInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideSpartanHlm } from '@spartan-ng/helm/utils';
import { routes } from './app.routes';
import { LiveEvents } from './core/live/live-events';
import { SessionStore } from './core/session/session-store';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    // XHR plutôt que fetch : seul XHR rapporte la progression d'un envoi (dépôt d'une piste).
    // fetch n'est recommandé que pour le rendu côté serveur, que ListenIn n'utilise pas.
    provideHttpClient(withXhr()),
    provideSpartanHlm(),
    // Un membre déjà connecté le reste après un rechargement de la page.
    provideAppInitializer(() => inject(SessionStore).restore()),
    // Flux d'événements en direct : s'ouvre et se ferme avec la session (ADR 0015).
    provideEnvironmentInitializer(() => inject(LiveEvents)),
  ],
};
