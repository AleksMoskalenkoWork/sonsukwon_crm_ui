import { BreakpointObserver } from '@angular/cdk/layout';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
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

import { CrmModuleId, getShortEnabledModules } from '../core/models/rbac.model';
import { AuthService } from '../core/services/auth.service';
import { CrmStoreService } from '../core/services/crm-store.service';
import { ProfileDialogComponent } from '../features/auth/profile-dialog.component';

interface NavItem {
  readonly moduleId: CrmModuleId;
  readonly label: string;
  readonly route: string;
  readonly icon: string;
  readonly badge?: 'pendingApps';
}

const ALL_NAV_ITEMS: readonly NavItem[] = [
  { moduleId: 'dashboard', label: 'Огляд клубу', route: '/dashboard', icon: 'dashboard' },
  { moduleId: 'athletes', label: 'Спортсмени', route: '/athletes', icon: 'groups' },
  { moduleId: 'groups', label: 'Групи', route: '/groups', icon: 'group_work' },
  { moduleId: 'coaches', label: 'Тренери', route: '/coaches', icon: 'sports_martial_arts' },
  { moduleId: 'competitions', label: 'Календар змагань', route: '/competitions', icon: 'event' },
  {
    moduleId: 'applications',
    label: 'Заявки на турнір',
    route: '/applications',
    icon: 'assignment',
    badge: 'pendingApps',
  },
  {
    moduleId: 'attestations',
    label: 'Атестація',
    route: '/attestations',
    icon: 'workspace_premium',
  },
  { moduleId: 'ratings', label: 'Рейтинг змагань', route: '/ratings', icon: 'leaderboard' },
  {
    moduleId: 'season_best',
    label: 'Кращий спортсмен сезону',
    route: '/season-best',
    icon: 'emoji_events',
  },
  {
    moduleId: 'management',
    label: 'Керування',
    route: '/management',
    icon: 'admin_panel_settings',
  },
];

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

  protected readonly navItems = computed(() =>
    ALL_NAV_ITEMS.filter((item) => this.auth.canAccessModule(item.moduleId)),
  );

  protected readonly visiblePendingAppsCount = computed(() => {
    if (!this.auth.canAccessModule('applications')) {
      return 0;
    }
    return this.store
      .applications()
      .filter(
        (app) =>
          app.status === 'pending' &&
          this.auth.canViewApplication(app, this.store.getAthleteById(app.athleteId)),
      ).length;
  });

  protected readonly roleStatusBanner = computed(() => {
    const user = this.auth.currentUser();
    if (!user || this.auth.isHeadAdmin()) {
      return '';
    }
    const perms = this.auth.activePermissions();
    const enabled = getShortEnabledModules(perms);
    const modulesText = enabled.length > 0 ? enabled.join(', ') : 'немає увімкнених модулів';
    const notes: string[] = [];
    if (perms.groups.enabled) {
      notes.push(perms.groups.groupsScope === 'own' ? 'тільки свої групи' : 'усі групи');
      notes.push(perms.groups.studentsScope === 'own' ? 'тільки свої учні' : 'усі учні');
      if (perms.groups.markAttendance) {
        notes.push(
          perms.groups.attendancePeriod === 'current_month'
            ? 'присутність лише за поточний місяць'
            : 'присутність за будь-який місяць',
        );
      }
    }
    const restrictions = notes.length > 0 ? ` (${notes.join(' · ')})` : '';
    return `Модель «${user.roleModelName}» (${user.name}). Доступні модулі: ${modulesText}${restrictions}.`;
  });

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

  protected openProfileDialog(): void {
    this.dialog.open(ProfileDialogComponent, {
      width: '520px',
      maxWidth: '95vw',
    });
  }

  protected async logout(): Promise<void> {
    await this.auth.logout();
    this.snackBar.open('Ви вийшли із системи.', 'OK', { duration: 2500 });
    await this.router.navigate(['/login']);
  }
}
