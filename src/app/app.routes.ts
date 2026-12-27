import { Routes } from '@angular/router';

import { authGuard, guestGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Вхід — Sonsukwon ITF CRM',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/login.component').then((m) => m.LoginComponent),
  },
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'dashboard',
  },
  {
    path: 'dashboard',
    title: 'Огляд — Sonsukwon ITF CRM',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
  },
  {
    path: 'athletes',
    title: 'Спортсмени — Sonsukwon ITF CRM',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/athletes/athletes.component').then((m) => m.AthletesComponent),
  },
  {
    path: 'groups',
    title: 'Групи — Sonsukwon ITF CRM',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/groups/groups.component').then((m) => m.GroupsComponent),
  },
  {
    path: 'coaches',
    title: 'Тренери — Sonsukwon ITF CRM',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/coaches/coaches.component').then((m) => m.CoachesComponent),
  },
  {
    path: 'competitions',
    title: 'Календар змагань — Sonsukwon ITF CRM',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/competitions/competitions.component').then((m) => m.CompetitionsComponent),
  },
  {
    path: 'applications',
    title: 'Заявки на турнір — Sonsukwon ITF CRM',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/applications/applications.component').then((m) => m.ApplicationsComponent),
  },
  {
    path: 'attestations',
    title: 'Атестація — Sonsukwon ITF CRM',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/attestations/attestations.component').then((m) => m.AttestationsComponent),
  },
  {
    path: 'ratings',
    title: 'Рейтинг змагань — Sonsukwon ITF CRM',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/ratings/ratings.component').then((m) => m.RatingsComponent),
  },
  {
    path: 'season-best',
    title: 'Кращий спортсмен сезону — Sonsukwon ITF CRM',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/season-best/season-best.component').then((m) => m.SeasonBestComponent),
  },
  {
    path: '**',
    redirectTo: 'dashboard',
  },
];
