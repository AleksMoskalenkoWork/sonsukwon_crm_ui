import { BreakpointObserver } from '@angular/cdk/layout';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import {
  MatListItem,
  MatListItemIcon,
  MatListItemMeta,
  MatListItemTitle,
  MatNavList,
} from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatToolbarModule } from '@angular/material/toolbar';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { Coach } from '../core/models/crm.models';
import { AuthService } from '../core/services/auth.service';
import { CrmStoreService } from '../core/services/crm-store.service';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../shared/components/confirm-dialog/confirm-dialog.component';

interface NavItem {
  readonly label: string;
  readonly route: string;
  readonly icon: string;
  readonly badge?: 'pendingApps';
}

@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatSidenavModule,
    MatToolbarModule,
    MatNavList,
    MatListItem,
    MatListItemIcon,
    MatListItemTitle,
    MatListItemMeta,
    MatIconModule,
    MatButtonModule,
    MatMenuModule,
    MatDividerModule,
  ],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
})
export class ShellComponent {
  private readonly breakpointObserver = inject(BreakpointObserver);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly router = inject(Router);

  protected readonly auth = inject(AuthService);
  protected readonly store = inject(CrmStoreService);
  protected readonly isMobile = signal(false);
  protected readonly sidenavOpen = signal(true);

  protected readonly navItems: readonly NavItem[] = [
    { label: 'Огляд клубу', route: '/dashboard', icon: 'dashboard' },
    { label: 'Спортсмени', route: '/athletes', icon: 'groups' },
    { label: 'Групи', route: '/groups', icon: 'group_work' },
    { label: 'Тренери', route: '/coaches', icon: 'sports_martial_arts' },
    { label: 'Календар змагань', route: '/competitions', icon: 'event' },
    { label: 'Заявки на турнір', route: '/applications', icon: 'assignment', badge: 'pendingApps' },
    { label: 'Атестація', route: '/attestations', icon: 'workspace_premium' },
    { label: 'Рейтинг змагань', route: '/ratings', icon: 'leaderboard' },
    { label: 'Кращий спортсмен сезону', route: '/season-best', icon: 'emoji_events' },
  ];

  constructor() {
    this.breakpointObserver
      .observe(['(max-width: 960px)'])
      .pipe(takeUntilDestroyed())
      .subscribe((state) => {
        this.isMobile.set(state.matches);
        this.sidenavOpen.set(!state.matches);
      });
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
    const ref = this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(
      ConfirmDialogComponent,
      {
        data: {
          title: 'Скинути демо-дані?',
          message:
            'Усі внесені зміни (спортсмени, групи, відвідуваність, результати та заявки) будуть замінені початковими демо-даними.',
          confirmLabel: 'Скинути дані',
          destructive: true,
        },
      },
    );
    ref.afterClosed().subscribe((confirmed) => {
      if (!confirmed) {
        return;
      }
      this.store.resetDemoData();
      this.snackBar.open('Демо-дані клубу успішно відновлено.', 'OK', { duration: 2800 });
    });
  }

  protected logout(): void {
    this.auth.logout();
    this.snackBar.open('Ви вийшли із системи.', 'OK', { duration: 2500 });
    void this.router.navigate(['/login']);
  }
}
