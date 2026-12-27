import { BreakpointObserver } from '@angular/cdk/layout';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { Coach } from './core/models/crm.models';
import { AuthService } from './core/services/auth.service';
import { CrmStoreService } from './core/services/crm-store.service';

interface NavItem {
  readonly label: string;
  readonly route: string;
  readonly icon: string;
  readonly badge?: 'pendingApps';
}

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatSidenavModule,
    MatToolbarModule,
    MatListModule,
    MatIconModule,
    MatButtonModule,
    MatMenuModule,
    MatDividerModule,
    MatTooltipModule,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly breakpointObserver = inject(BreakpointObserver);
  private readonly snackBar = inject(MatSnackBar);
  private readonly router = inject(Router);

  protected readonly auth = inject(AuthService);
  protected readonly store = inject(CrmStoreService);
  protected readonly isMobile = signal(false);
  protected readonly sidenavOpen = signal(true);

  protected readonly navItems: readonly NavItem[] = [
    { label: 'Огляд клубу', route: '/dashboard', icon: 'dashboard' },
    { label: 'Спортсмени', route: '/athletes', icon: 'groups' },
    { label: 'Тренери', route: '/coaches', icon: 'sports_martial_arts' },
    { label: 'Календар змагань', route: '/competitions', icon: 'event' },
    { label: 'Заявки на турнір', route: '/applications', icon: 'assignment', badge: 'pendingApps' },
    { label: 'Атестація', route: '/attestations', icon: 'workspace_premium' },
    { label: 'Рейтинг змагань', route: '/ratings', icon: 'leaderboard' },
    { label: 'Кращий спортсмен сезону', route: '/season-best', icon: 'emoji_events' },
  ];

  constructor() {
    const subscription = this.breakpointObserver
      .observe(['(max-width: 960px)'])
      .subscribe((state) => {
        this.isMobile.set(state.matches);
        this.sidenavOpen.set(!state.matches);
      });
    // Ensure cleanup only when needed; root component lives for app lifetime.
    void subscription;
  }

  protected toggleSidenav(): void {
    this.sidenavOpen.update((open) => !open);
  }

  protected onNavClick(): void {
    if (this.isMobile()) {
      this.sidenavOpen.set(false);
    }
  }

  protected selectSeason(season: string): void {
    this.store.setSelectedSeason(season);
  }

  protected switchToAdmin(): void {
    this.auth.switchToHeadAdmin();
    this.snackBar.open('Увімкнено роль: Головний адмін (повний доступ)', 'OK', {
      duration: 2800,
    });
  }

  protected switchToCoach(coach: Coach): void {
    this.auth.switchToCoach(coach);
    this.snackBar.open(
      `Увімкнено роль: Тренер ${coach.fullName} (лише свої спортсмени, зміна поясу заблокована)`,
      'OK',
      { duration: 3500 },
    );
  }

  protected resetDemoData(): void {
    this.store.resetDemoData();
    this.snackBar.open('Демо-дані клубу успішно відновлено.', 'OK', { duration: 2800 });
  }

  protected logout(): void {
    this.auth.logout();
    this.snackBar.open('Ви вийшли із системи.', 'OK', { duration: 2500 });
    void this.router.navigate(['/login']);
  }
}
