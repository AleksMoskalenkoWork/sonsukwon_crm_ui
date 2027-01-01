import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';

import { Coach } from '../../core/models/crm.models';
import { AuthService } from '../../core/services/auth.service';
import { CoachesService, CoachPayload } from '../../core/services/coaches.service';
import { CrmStoreService } from '../../core/services/crm-store.service';
import { computeCoachRatings, formatPoints } from '../../core/utils/scoring.util';
import { BeltBadgeComponent } from '../../shared/components/belt-badge/belt-badge.component';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { CoachDialogComponent, CoachDialogData } from './coach-dialog.component';

type StatusFilter = 'all' | 'active' | 'inactive';

@Component({
  selector: 'app-coaches',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatTabsModule,
    MatCardModule,
    MatTableModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    PageHeaderComponent,
    BeltBadgeComponent,
  ],
  template: `
    <div class="page-container">
      <app-page-header
        title="Тренери клубу"
        [subtitle]="
          'Загальний перелік, профілі та рейтинг тренерів · Сезон ' + store.selectedSeason()
        "
      >
        <button
          mat-stroked-button
          type="button"
          (click)="reload()"
          [disabled]="coachesService.loading()"
        >
          <mat-icon aria-hidden="true">refresh</mat-icon>
          Оновити
        </button>
        @if (auth.canManageCoaches()) {
          <button mat-flat-button type="button" (click)="openCreateDialog()">
            <mat-icon aria-hidden="true">person_add</mat-icon>
            Додати тренера
          </button>
        }
      </app-page-header>

      <mat-tab-group class="surface-card tabs-shell" animationDuration="150ms">
        <mat-tab label="Загальний перелік тренерів">
          <div class="tab-content">
            <div class="filter-toolbar">
              <mat-form-field appearance="outline" class="search-field" subscriptSizing="dynamic">
                <mat-label>Пошук тренера</mat-label>
                <mat-icon matPrefix aria-hidden="true">search</mat-icon>
                <input
                  matInput
                  type="search"
                  [value]="searchQuery()"
                  (input)="onSearchInput($event)"
                  placeholder="ПІБ, спеціалізація, зал або телефон"
                />
                @if (searchQuery().length > 0) {
                  <button
                    mat-icon-button
                    matSuffix
                    type="button"
                    aria-label="Очистити пошук"
                    (click)="searchQuery.set('')"
                  >
                    <mat-icon aria-hidden="true">close</mat-icon>
                  </button>
                }
              </mat-form-field>

              <mat-form-field appearance="outline" class="status-field" subscriptSizing="dynamic">
                <mat-label>Статус</mat-label>
                <mat-select [value]="statusFilter()" (valueChange)="statusFilter.set($event)">
                  <mat-option value="all">Усі ({{ coachesService.coaches().length }})</mat-option>
                  <mat-option value="active"
                    >Активні ({{ coachesService.activeCoaches().length }})</mat-option
                  >
                  <mat-option value="inactive">Неактивні ({{ inactiveCount() }})</mat-option>
                </mat-select>
              </mat-form-field>

              @if (hasActiveFilters()) {
                <button mat-stroked-button type="button" (click)="resetFilters()">
                  <mat-icon aria-hidden="true">filter_alt_off</mat-icon>
                  Скинути фільтри
                </button>
              }
            </div>

            @if (coachesService.error()) {
              <div class="error-banner" role="alert">
                <mat-icon aria-hidden="true">error_outline</mat-icon>
                <span class="error-banner-text">{{ coachesService.error() }}</span>
                <button
                  mat-stroked-button
                  type="button"
                  (click)="reload()"
                  [disabled]="coachesService.loading()"
                >
                  <mat-icon aria-hidden="true">refresh</mat-icon>
                  Спробувати ще раз
                </button>
              </div>
            }

            @if (coachesService.loading()) {
              <div class="loading-state">
                <mat-spinner diameter="28" />
                <span>Завантаження переліку тренерів…</span>
              </div>
            } @else if (filteredCoaches().length === 0) {
              <div class="empty-state">
                <mat-icon aria-hidden="true">sports_martial_arts</mat-icon>
                <span>
                  {{
                    coachesService.coaches().length === 0
                      ? 'Тренерів ще не додано.'
                      : 'За заданими фільтрами тренерів не знайдено.'
                  }}
                </span>
                @if (coachesService.coaches().length === 0 && auth.canManageCoaches()) {
                  <button mat-flat-button type="button" (click)="openCreateDialog()">
                    <mat-icon aria-hidden="true">person_add</mat-icon>
                    Додати тренера
                  </button>
                } @else if (hasActiveFilters()) {
                  <button mat-stroked-button type="button" (click)="resetFilters()">
                    <mat-icon aria-hidden="true">filter_alt_off</mat-icon>
                    Скинути фільтри
                  </button>
                }
              </div>
            } @else {
              <div class="table-wrapper">
                <table
                  mat-table
                  [dataSource]="filteredCoaches()"
                  class="data-table"
                  aria-label="Загальний перелік тренерів"
                >
                  <ng-container matColumnDef="fullName">
                    <th mat-header-cell *matHeaderCellDef>Тренер</th>
                    <td mat-cell *matCellDef="let coach">
                      <div class="cell-primary">{{ coach.fullName }}</div>
                      <app-belt-badge [rank]="coach.beltRank" [compact]="true" />
                    </td>
                  </ng-container>

                  <ng-container matColumnDef="specialization">
                    <th mat-header-cell *matHeaderCellDef>Спеціалізація</th>
                    <td mat-cell *matCellDef="let coach">{{ coach.specialization || '—' }}</td>
                  </ng-container>

                  <ng-container matColumnDef="gymLocation">
                    <th mat-header-cell *matHeaderCellDef>Зал / філія</th>
                    <td mat-cell *matCellDef="let coach">{{ coach.gymLocation || '—' }}</td>
                  </ng-container>

                  <ng-container matColumnDef="phone">
                    <th mat-header-cell *matHeaderCellDef>Телефон</th>
                    <td mat-cell *matCellDef="let coach">{{ coach.phone || '—' }}</td>
                  </ng-container>

                  <ng-container matColumnDef="experience">
                    <th mat-header-cell *matHeaderCellDef>Стаж</th>
                    <td mat-cell *matCellDef="let coach">{{ coach.experienceYears }} р.</td>
                  </ng-container>

                  <ng-container matColumnDef="status">
                    <th mat-header-cell *matHeaderCellDef>Статус</th>
                    <td mat-cell *matCellDef="let coach">
                      <span
                        class="status-badge"
                        [class.status-active]="coach.active"
                        [class.status-inactive]="!coach.active"
                      >
                        {{ coach.active ? 'Активний' : 'Неактивний' }}
                      </span>
                    </td>
                  </ng-container>

                  <ng-container matColumnDef="actions">
                    <th mat-header-cell *matHeaderCellDef>Дії</th>
                    <td mat-cell *matCellDef="let coach" class="actions-cell">
                      <button
                        mat-icon-button
                        type="button"
                        matTooltip="Редагувати"
                        aria-label="Редагувати тренера"
                        (click)="openEditDialog(coach)"
                      >
                        <mat-icon aria-hidden="true">edit</mat-icon>
                      </button>
                      <button
                        mat-icon-button
                        type="button"
                        matTooltip="Видалити"
                        aria-label="Видалити тренера"
                        (click)="confirmDelete(coach)"
                      >
                        <mat-icon aria-hidden="true">delete</mat-icon>
                      </button>
                    </td>
                  </ng-container>

                  <tr mat-header-row *matHeaderRowDef="listColumns()"></tr>
                  <tr mat-row *matRowDef="let row; columns: listColumns()"></tr>
                </table>
              </div>
            }
          </div>
        </mat-tab>

        @if (auth.canViewCoachProfiles()) {
          <mat-tab label="Профілі">
            <div class="tab-content">
              @if (coachRatings().length === 0) {
                <div class="empty-state">
                  <mat-icon aria-hidden="true">badge</mat-icon>
                  <span>Профілів тренерів ще немає.</span>
                </div>
              } @else {
                <div class="coaches-grid">
                  @for (row of coachRatings(); track row.coach.id; let i = $index) {
                    <mat-card class="coach-card" appearance="outlined">
                      <mat-card-header>
                        <div class="coach-avatar" mat-card-avatar aria-hidden="true">
                          {{ getInitials(row.coach.fullName) }}
                        </div>
                        <mat-card-title>{{ row.coach.fullName }}</mat-card-title>
                        <mat-card-subtitle>{{
                          row.coach.specialization || 'Тренер клубу'
                        }}</mat-card-subtitle>
                      </mat-card-header>

                      <mat-card-content class="coach-body">
                        <div class="coach-belt-line">
                          <app-belt-badge [rank]="row.coach.beltRank" />
                          <span class="rank-pill"
                            >#{{ i + 1 }} у рейтингу · {{ formatPoints(row.totalPoints) }} б.</span
                          >
                        </div>

                        @if (row.coach.bio) {
                          <p class="coach-bio">{{ row.coach.bio }}</p>
                        }

                        <div class="coach-meta">
                          <div class="meta-item">
                            <mat-icon aria-hidden="true">history_edu</mat-icon>
                            <span>Стаж: {{ row.coach.experienceYears }} р.</span>
                          </div>
                          @if (row.coach.gymLocation) {
                            <div class="meta-item">
                              <mat-icon aria-hidden="true">location_on</mat-icon>
                              <span>{{ row.coach.gymLocation }}</span>
                            </div>
                          }
                          @if (row.coach.phone) {
                            <div class="meta-item">
                              <mat-icon aria-hidden="true">call</mat-icon>
                              <span>{{ row.coach.phone }}</span>
                            </div>
                          }
                          <div class="meta-item">
                            <mat-icon aria-hidden="true">groups</mat-icon>
                            <span
                              >Учнів: {{ row.activeAthletesCount }} активних ({{
                                row.totalAthletesCount
                              }}
                              всього)</span
                            >
                          </div>
                        </div>
                      </mat-card-content>

                      @if (auth.canManageCoaches()) {
                        <mat-card-actions align="end">
                          <button mat-button type="button" (click)="openEditDialog(row.coach)">
                            <mat-icon aria-hidden="true">edit</mat-icon>
                            Редагувати
                          </button>
                        </mat-card-actions>
                      }
                    </mat-card>
                  }
                </div>
              }
            </div>
          </mat-tab>
        }

        @if (auth.canViewCoachRatings()) {
          <mat-tab label="Рейтинг тренерів">
            <div class="tab-content">
              <div class="role-notice">
                <mat-icon aria-hidden="true">info</mat-icon>
                <span>
                  Рейтинг формується як сума турнірних балів усіх спортсменів тренера за обраний
                  сезон (3 / 1,5 / 2 / 1 / 0,5).
                </span>
              </div>

              @if (coachRatings().length === 0) {
                <div class="empty-state">
                  <mat-icon aria-hidden="true">leaderboard</mat-icon>
                  <span>Даних для рейтингу тренерів ще немає.</span>
                </div>
              } @else {
                <div class="table-wrapper">
                  <table
                    mat-table
                    [dataSource]="coachRatings()"
                    class="data-table"
                    aria-label="Рейтинг тренерів"
                  >
                    <ng-container matColumnDef="rank">
                      <th mat-header-cell *matHeaderCellDef>#</th>
                      <td mat-cell *matCellDef="let row; let i = index">
                        <span class="rank-badge" [class]="'rank-badge rank-' + (i + 1)">{{
                          i + 1
                        }}</span>
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="coach">
                      <th mat-header-cell *matHeaderCellDef>Тренер</th>
                      <td mat-cell *matCellDef="let row">
                        <div class="cell-primary">{{ row.coach.fullName }}</div>
                        <app-belt-badge [rank]="row.coach.beltRank" [compact]="true" />
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="athletes">
                      <th mat-header-cell *matHeaderCellDef>Спортсмени</th>
                      <td mat-cell *matCellDef="let row">
                        <strong>{{ row.activeAthletesCount }}</strong> активних /
                        {{ row.totalAthletesCount }} всього
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="medals">
                      <th mat-header-cell *matHeaderCellDef>Медалі (1≥2 / 1(1) / 2 / 3 / б.м.)</th>
                      <td mat-cell *matCellDef="let row">
                        {{ row.firstPlaceMulti }} / {{ row.firstPlaceSolo }} /
                        {{ row.secondPlace }} / {{ row.thirdPlace }} / {{ row.noPlace }}
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="entries">
                      <th mat-header-cell *matHeaderCellDef>Виступів</th>
                      <td mat-cell *matCellDef="let row">{{ row.totalEntries }}</td>
                    </ng-container>

                    <ng-container matColumnDef="points">
                      <th mat-header-cell *matHeaderCellDef>Бали сезону</th>
                      <td mat-cell *matCellDef="let row">
                        <span class="points-pill">{{ formatPoints(row.totalPoints) }} б.</span>
                      </td>
                    </ng-container>

                    <tr mat-header-row *matHeaderRowDef="ratingColumns"></tr>
                    <tr mat-row *matRowDef="let row; columns: ratingColumns"></tr>
                  </table>
                </div>
              }
            </div>
          </mat-tab>
        }
      </mat-tab-group>
    </div>
  `,
  styles: `
    .tab-content {
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .filter-toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
    }

    .search-field {
      flex: 1 1 280px;
    }

    .status-field {
      width: 200px;
    }

    .loading-state,
    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 12px;
      padding: 40px 16px;
      text-align: center;
      color: var(--crm-text-muted);
    }

    .actions-cell {
      white-space: nowrap;
    }

    .coaches-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(330px, 1fr));
      gap: 16px;
    }

    .coach-card {
      border-radius: 12px;
    }

    .coach-avatar {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: var(--crm-navy);
      color: #ffffff;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 0.95rem;
    }

    .coach-body {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding-top: 10px;
    }

    .coach-belt-line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .rank-pill {
      font-size: 0.78rem;
      font-weight: 600;
      padding: 3px 10px;
      border-radius: 999px;
      background: #e8eef8;
      color: var(--crm-navy);
    }

    .coach-bio {
      margin: 0;
      font-size: 0.88rem;
      line-height: 1.5;
      color: var(--crm-text);
    }

    .coach-meta {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding-top: 6px;
      border-top: 1px solid var(--crm-border);
    }

    .meta-item {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.82rem;
      color: var(--crm-text-muted);
    }

    .meta-item mat-icon {
      font-size: 17px;
      width: 17px;
      height: 17px;
    }

    .status-inactive {
      background: var(--crm-danger-bg);
      color: var(--crm-danger-fg);
    }
  `,
})
export class CoachesComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly store = inject(CrmStoreService);
  protected readonly coachesService = inject(CoachesService);
  protected readonly auth = inject(AuthService);
  protected readonly formatPoints = formatPoints;
  protected readonly ratingColumns: readonly string[] = [
    'rank',
    'coach',
    'athletes',
    'medals',
    'entries',
    'points',
  ];

  protected readonly searchQuery = signal('');
  protected readonly statusFilter = signal<StatusFilter>('all');

  protected readonly hasActiveFilters = computed(
    () => this.searchQuery().trim().length > 0 || this.statusFilter() !== 'all',
  );

  protected readonly inactiveCount = computed(
    () => this.coachesService.coaches().filter((c) => !c.active).length,
  );

  protected readonly listColumns = computed<readonly string[]>(() => {
    const base = ['fullName', 'specialization', 'gymLocation', 'phone', 'experience', 'status'];
    return this.auth.canManageCoaches() ? [...base, 'actions'] : base;
  });

  protected readonly filteredCoaches = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const status = this.statusFilter();

    return this.coachesService.coaches().filter((coach) => {
      if (status === 'active' && !coach.active) {
        return false;
      }
      if (status === 'inactive' && coach.active) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        coach.fullName.toLowerCase().includes(query) ||
        coach.specialization.toLowerCase().includes(query) ||
        coach.gymLocation.toLowerCase().includes(query) ||
        coach.phone.toLowerCase().includes(query)
      );
    });
  });

  protected readonly coachRatings = computed(() =>
    computeCoachRatings(
      this.coachesService.coaches(),
      this.store.athletes(),
      this.store.competitions(),
      this.store.results(),
      this.store.selectedSeason(),
    ),
  );

  protected onSearchInput(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement) {
      this.searchQuery.set(target.value);
    }
  }

  protected resetFilters(): void {
    this.searchQuery.set('');
    this.statusFilter.set('all');
  }

  protected reload(): void {
    void this.coachesService.loadCoaches();
  }

  protected getInitials(fullName: string): string {
    return fullName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0] ?? '')
      .join('')
      .toUpperCase();
  }

  protected openCreateDialog(): void {
    const ref = this.dialog.open<CoachDialogComponent, CoachDialogData, CoachPayload>(
      CoachDialogComponent,
      { data: { coach: null }, maxWidth: '580px' },
    );
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((payload) => {
        if (payload) {
          void this.handleCreateCoach(payload);
        }
      });
  }

  protected openEditDialog(coach: Coach): void {
    const ref = this.dialog.open<CoachDialogComponent, CoachDialogData, CoachPayload>(
      CoachDialogComponent,
      { data: { coach }, maxWidth: '580px' },
    );
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((payload) => {
        if (payload) {
          void this.handleUpdateCoach(coach.id, payload);
        }
      });
  }

  protected confirmDelete(coach: Coach): void {
    const ref = this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(
      ConfirmDialogComponent,
      {
        data: {
          title: 'Видалити тренера?',
          message: `Ви дійсно хочете видалити тренера «${coach.fullName}»? Цю дію неможливо скасувати.`,
          confirmLabel: 'Видалити',
          destructive: true,
        },
      },
    );
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (confirmed) {
          void this.handleDeleteCoach(coach.id);
        }
      });
  }

  private async handleCreateCoach(payload: CoachPayload): Promise<void> {
    const res = await this.coachesService.createCoach(payload);
    this.snackBar.open(res.ok ? 'Тренера додано.' : (res.error ?? 'Помилка.'), 'OK', {
      duration: 3000,
    });
  }

  private async handleUpdateCoach(coachId: string, payload: CoachPayload): Promise<void> {
    const res = await this.coachesService.updateCoach(coachId, payload);
    this.snackBar.open(res.ok ? 'Профіль тренера оновлено.' : (res.error ?? 'Помилка.'), 'OK', {
      duration: 3000,
    });
  }

  private async handleDeleteCoach(coachId: string): Promise<void> {
    const res = await this.coachesService.deleteCoach(coachId);
    this.snackBar.open(res.ok ? 'Тренера видалено.' : (res.error ?? 'Помилка.'), 'OK', {
      duration: 3000,
    });
  }
}
