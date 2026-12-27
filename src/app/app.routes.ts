import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'dashboard',
  },
  {
    path: 'dashboard',
    title: 'Огляд — Sonsukwon ITF CRM',
    loadComponent: () =>
      import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
  },
  {
    path: 'athletes',
    title: 'Спортсмени — Sonsukwon ITF CRM',
    loadComponent: () =>
      import('./features/athletes/athletes.component').then((m) => m.AthletesComponent),
  },
  {
    path: 'coaches',
    title: 'Тренери — Sonsukwon ITF CRM',
    loadComponent: () =>
      import('./features/coaches/coaches.component').then((m) => m.CoachesComponent),
  },
  {
    path: 'competitions',
    title: 'Календар змагань — Sonsukwon ITF CRM',
    loadComponent: () =>
      import('./features/competitions/competitions.component').then((m) => m.CompetitionsComponent),
  },
  {
    path: 'applications',
    title: 'Заявки на турнір — Sonsukwon ITF CRM',
    loadComponent: () =>
      import('./features/applications/applications.component').then((m) => m.ApplicationsComponent),
  },
  {
    path: 'attestations',
    title: 'Атестація — Sonsukwon ITF CRM',
    loadComponent: () =>
      import('./features/attestations/attestations.component').then((m) => m.AttestationsComponent),
  },
  {
    path: 'ratings',
    title: 'Рейтинг змагань — Sonsukwon ITF CRM',
    loadComponent: () =>
      import('./features/ratings/ratings.component').then((m) => m.RatingsComponent),
  },
  {
    path: 'season-best',
    title: 'Кращий спортсмен сезону — Sonsukwon ITF CRM',
    loadComponent: () =>
      import('./features/season-best/season-best.component').then((m) => m.SeasonBestComponent),
  },
  {
    path: '**',
    redirectTo: 'dashboard',
  },
];
