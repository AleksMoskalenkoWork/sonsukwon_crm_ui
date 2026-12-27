import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { authGuard, guestGuard, moduleAccessGuard } from './core/guards/auth.guard';
import { AuthService } from './core/services/auth.service';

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
    canActivate: [authGuard],
    canActivateChild: [authGuard],
    loadComponent: () =>
      import('./layout/shell.component').then((m) => m.ShellComponent),
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: () => inject(AuthService).getDefaultRoute(),
      },
      {
        path: 'dashboard',
        title: 'Огляд — Sonsukwon ITF CRM',
        data: { module: 'dashboard' },
        canActivate: [moduleAccessGuard],
        loadComponent: () =>
          import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
      },
      {
        path: 'athletes',
        title: 'Спортсмени — Sonsukwon ITF CRM',
        data: { module: 'athletes' },
        canActivate: [moduleAccessGuard],
        loadComponent: () =>
          import('./features/athletes/athletes.component').then((m) => m.AthletesComponent),
      },
      {
        path: 'groups',
        title: 'Групи — Sonsukwon ITF CRM',
        data: { module: 'groups' },
        canActivate: [moduleAccessGuard],
        loadComponent: () =>
          import('./features/groups/groups.component').then((m) => m.GroupsComponent),
      },
      {
        path: 'coaches',
        title: 'Тренери — Sonsukwon ITF CRM',
        data: { module: 'coaches' },
        canActivate: [moduleAccessGuard],
        loadComponent: () =>
          import('./features/coaches/coaches.component').then((m) => m.CoachesComponent),
      },
      {
        path: 'competitions',
        title: 'Календар змагань — Sonsukwon ITF CRM',
        data: { module: 'competitions' },
        canActivate: [moduleAccessGuard],
        loadComponent: () =>
          import('./features/competitions/competitions.component').then(
            (m) => m.CompetitionsComponent,
          ),
      },
      {
        path: 'applications',
        title: 'Заявки на турнір — Sonsukwon ITF CRM',
        data: { module: 'applications' },
        canActivate: [moduleAccessGuard],
        loadComponent: () =>
          import('./features/applications/applications.component').then(
            (m) => m.ApplicationsComponent,
          ),
      },
      {
        path: 'attestations',
        title: 'Атестація — Sonsukwon ITF CRM',
        data: { module: 'attestations' },
        canActivate: [moduleAccessGuard],
        loadComponent: () =>
          import('./features/attestations/attestations.component').then(
            (m) => m.AttestationsComponent,
          ),
      },
      {
        path: 'ratings',
        title: 'Рейтинг змагань — Sonsukwon ITF CRM',
        data: { module: 'ratings' },
        canActivate: [moduleAccessGuard],
        loadComponent: () =>
          import('./features/ratings/ratings.component').then((m) => m.RatingsComponent),
      },
      {
        path: 'season-best',
        title: 'Кращий спортсмен сезону — Sonsukwon ITF CRM',
        data: { module: 'season_best' },
        canActivate: [moduleAccessGuard],
        loadComponent: () =>
          import('./features/season-best/season-best.component').then(
            (m) => m.SeasonBestComponent,
          ),
      },
      {
        path: 'management',
        title: 'Керування доступом — Sonsukwon ITF CRM',
        data: { module: 'management' },
        canActivate: [moduleAccessGuard],
        loadComponent: () =>
          import('./features/management/management.component').then(
            (m) => m.ManagementComponent,
          ),
      },
      {
        path: 'no-access',
        title: 'Доступ обмежено — Sonsukwon ITF CRM',
        loadComponent: () =>
          import('./features/auth/no-access.component').then((m) => m.NoAccessComponent),
      },
    ],
  },
  {
    path: '**',
    redirectTo: () => inject(AuthService).getDefaultRoute(),
  },
];
