import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/session/guards';
import { HomePage } from './features/home/home-page';
import { notSelfGuard } from './features/musician/not-self.guard';

export const routes: Routes = [
  // Pages des visiteurs : un membre connecté est envoyé sur « Découvrir ».
  {
    path: '',
    pathMatch: 'full',
    component: HomePage,
    canActivate: [guestGuard],
    title: 'ListenIn',
  },
  {
    path: 'inscription',
    canActivate: [guestGuard],
    title: 'Créer votre compte · ListenIn',
    loadComponent: () => import('./features/identity/signup/signup-page'),
  },
  {
    path: 'connexion',
    canActivate: [guestGuard],
    title: 'Se connecter · ListenIn',
    loadComponent: () => import('./features/identity/login/login-page'),
  },
  // Application connectée : la coquille et ses pages, réservées aux membres.
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./features/shell/app-shell').then((m) => m.AppShell),
    children: [
      {
        path: 'decouvrir',
        title: 'Découvrir · ListenIn',
        loadComponent: () => import('./features/discover/discover-page'),
      },
      {
        path: 'profil',
        title: 'Mon profil · ListenIn',
        loadComponent: () => import('./features/profile/profile-page'),
      },
      {
        path: 'bienvenue',
        title: 'Complétez votre profil · ListenIn',
        loadComponent: () => import('./features/profile/welcome-page'),
      },
      {
        path: 'recherche',
        title: 'Rechercher · ListenIn',
        loadComponent: () => import('./features/search/search-page'),
      },
      {
        path: 'messages',
        title: 'Messages · ListenIn',
        loadComponent: () => import('./features/messages/messages-page'),
        children: [
          { path: '', loadComponent: () => import('./features/messages/no-conversation') },
          { path: ':id', loadComponent: () => import('./features/messages/conversation-view') },
        ],
      },
      {
        path: 'mes-pistes',
        title: 'Mes pistes · ListenIn',
        loadComponent: () => import('./features/tracks/my-tracks-page'),
      },
      {
        path: 'notifications',
        title: 'Notifications · ListenIn',
        loadComponent: () => import('./features/notifications/notifications-page'),
      },
      {
        path: 'musiciens/:id',
        title: "Profil d'un musicien · ListenIn",
        canActivate: [notSelfGuard],
        loadComponent: () => import('./features/musician/musician-page'),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
