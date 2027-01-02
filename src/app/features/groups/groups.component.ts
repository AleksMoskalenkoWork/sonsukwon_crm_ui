import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTabsModule } from '@angular/material/tabs';

import { TrainingGroup } from '../../core/models/crm.models';
import { AuthService } from '../../core/services/auth.service';
import { CrmStoreService, TrainingGroupPayload } from '../../core/services/crm-store.service';
import {
  computeOverallAttendanceSummary,
  formatIsoMonthLocal,
} from '../../core/utils/attendance.util';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { AttendanceJournalComponent } from './attendance-journal.component';
import { AttendanceReportComponent } from './attendance-report.component';
import { GroupDialogComponent, GroupDialogData } from './group-dialog.component';

@Component({
  selector: 'app-groups',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatTabsModule,
    PageHeaderComponent,
    AttendanceJournalComponent,
    AttendanceReportComponent,
  ],
  template: `
    <div class="page-container">
      <app-page-header
        title="Навчальні групи"
        subtitle="Закріплення тренерів і спортсменів, відмітка присутності та загальний звіт адміністратора"
      >
        @if (auth.canManageGroups()) {
          <button mat-flat-button type="button" class="no-print" (click)="openCreateDialog()">
            <mat-icon aria-hidden="true">add</mat-icon>
            Нова група
          </button>
        }
      </app-page-header>

      @if (!auth.isHeadAdmin()) {
        <div class="role-notice no-print">
          <mat-icon aria-hidden="true">info</mat-icon>
          <span>{{ accessNoticeText() }}</span>
        </div>
      }

      <mat-tab-group
        class="surface-card"
        animationDuration="150ms"
        [selectedIndex]="selectedTabIndex()"
        (selectedIndexChange)="selectedTabIndex.set($event)"
      >
        <mat-tab label="Групи та склад">
          <div class="tab-content">
            <div class="filter-bar">
              <mat-form-field appearance="outline" class="filter-field-search">
                <mat-label>Пошук за назвою, залом або розкладом</mat-label>
                <mat-icon matPrefix aria-hidden="true">search</mat-icon>
                <input
                  matInput
                  [value]="searchTerm()"
                  (input)="onSearchInput($event)"
                  placeholder="Введіть назву групи..."
                />
                @if (searchTerm().length > 0) {
                  <button
                    mat-icon-button
                    matSuffix
                    type="button"
                    aria-label="Очистити пошук"
                    (click)="searchTerm.set('')"
                  >
                    <mat-icon aria-hidden="true">close</mat-icon>
                  </button>
                }
              </mat-form-field>

              @if (!auth.hasOwnGroupsScopeOnly()) {
                <mat-form-field appearance="outline" class="filter-field">
                  <mat-label>Тренер</mat-label>
                  <mat-select
                    [value]="coachFilter()"
                    (selectionChange)="coachFilter.set($event.value)"
                  >
                    <mat-option value="all">Усі тренери</mat-option>
                    @for (coach of store.coaches(); track coach.id) {
                      <mat-option [value]="coach.id">{{ coach.fullName }}</mat-option>
                    }
                  </mat-select>
                </mat-form-field>
              }

              <mat-form-field appearance="outline" class="filter-field">
                <mat-label>Статус</mat-label>
                <mat-select
                  [value]="statusFilter()"
                  (selectionChange)="statusFilter.set($event.value)"
                >
                  <mat-option value="active">Активні</mat-option>
                  <mat-option value="archived">Архівні</mat-option>
                  <mat-option value="all">Усі</mat-option>
                </mat-select>
              </mat-form-field>

              @if (!auth.isHeadAdmin() && !auth.hasOwnGroupsScopeOnly()) {
                <mat-slide-toggle
                  class="only-mine-toggle"
                  [checked]="onlyMine()"
                  (change)="onlyMine.set($event.checked)"
                >
                  Тільки мої групи
                </mat-slide-toggle>
              }

              @if (hasActiveFilters()) {
                <button
                  mat-stroked-button
                  type="button"
                  class="filter-reset-btn"
                  (click)="resetFilters()"
                >
                  <mat-icon aria-hidden="true">filter_alt_off</mat-icon>
                  Скинути фільтри
                </button>
              }
            </div>

            @if (filteredGroups().length === 0) {
              <div class="empty-state">
                <mat-icon aria-hidden="true">group_work</mat-icon>
                <span>За вибраними фільтрами груп не знайдено.</span>
                @if (hasActiveFilters()) {
                  <button mat-stroked-button type="button" (click)="resetFilters()">
                    <mat-icon aria-hidden="true">filter_alt_off</mat-icon>
                    Скинути фільтри
                  </button>
                } @else if (auth.canManageGroups()) {
                  <button mat-flat-button type="button" (click)="openCreateDialog()">
                    <mat-icon aria-hidden="true">add</mat-icon>
                    Нова група
                  </button>
                }
              </div>
            } @else {
              <div class="groups-grid">
                @for (group of filteredGroups(); track group.id) {
                  <mat-card class="group-card" appearance="outlined">
                    <mat-card-header>
                      <mat-card-title>{{ group.name }}</mat-card-title>
                      <mat-card-subtitle>{{ group.schedule }}</mat-card-subtitle>
                    </mat-card-header>

                    <mat-card-content class="group-body">
                      <div class="badges-row">
                        <span
                          class="status-badge"
                          [class.status-active]="group.active"
                          [class.status-archived]="!group.active"
                        >
                          {{ group.active ? 'Активна' : 'Архівна' }}
                        </span>
                        @if (auth.isAssignedToGroup(group)) {
                          <span class="status-badge status-info">Ваша група</span>
                        }
                        @if (group.ageCategory) {
                          <span class="status-badge status-upcoming">{{ group.ageCategory }}</span>
                        }
                      </div>

                      @if (group.description) {
                        <p class="group-desc">{{ group.description }}</p>
                      }

                      <div class="group-meta">
                        <div class="meta-item">
                          <mat-icon aria-hidden="true">location_on</mat-icon>
                          <span>{{ group.gymLocation }}</span>
                        </div>
                        <div class="meta-item">
                          <mat-icon aria-hidden="true">sports_martial_arts</mat-icon>
                          <span>Тренери: {{ coachNames(group) }}</span>
                        </div>
                        <div class="meta-item">
                          <mat-icon aria-hidden="true">analytics</mat-icon>
                          <span>
                            Тренувань: <strong>{{ groupStats(group.id).sessionsCount }}</strong> ·
                            Відвідуваність: <strong>{{ groupStats(group.id).rate }}%</strong> ·
                            Тариф: <strong>{{ group.sessionPrice }} грн</strong>
                          </span>
                        </div>
                      </div>

                      <div class="roster-block">
                        <span class="cell-secondary">
                          {{ auth.hasOwnGroupStudentsScopeOnly() ? 'Ваші учні' : 'Склад' }} ({{
                            visibleAthleteNames(group).length
                          }}):
                        </span>
                        <mat-chip-set aria-label="Склад групи">
                          @for (name of athletePreview(group); track name) {
                            <mat-chip>{{ name }}</mat-chip>
                          }
                          @if (visibleAthleteNames(group).length > 5) {
                            <mat-chip>+{{ visibleAthleteNames(group).length - 5 }}</mat-chip>
                          }
                        </mat-chip-set>
                      </div>
                    </mat-card-content>

                    <mat-card-actions class="card-actions">
                      <button mat-flat-button type="button" (click)="openJournal(group)">
                        <mat-icon aria-hidden="true">
                          {{
                            auth.canMarkAttendanceForGroup(group, currentMonth)
                              ? 'fact_check'
                              : 'visibility'
                          }}
                        </mat-icon>
                        {{
                          auth.canMarkAttendanceForGroup(group, currentMonth)
                            ? 'Відмітити присутність'
                            : 'Переглянути журнал'
                        }}
                      </button>

                      @if (auth.canManageGroups()) {
                        <button
                          mat-icon-button
                          type="button"
                          (click)="openEditDialog(group)"
                          [attr.aria-label]="'Редагувати групу ' + group.name"
                        >
                          <mat-icon aria-hidden="true">edit</mat-icon>
                        </button>
                        <button
                          mat-icon-button
                          type="button"
                          (click)="toggleActive(group)"
                          [attr.aria-label]="
                            (group.active ? 'Архівувати ' : 'Активувати ') + group.name
                          "
                        >
                          <mat-icon aria-hidden="true">
                            {{ group.active ? 'archive' : 'unarchive' }}
                          </mat-icon>
                        </button>
                        <button
                          mat-icon-button
                          type="button"
                          (click)="deleteGroup(group)"
                          [attr.aria-label]="'Видалити групу ' + group.name"
                        >
                          <mat-icon aria-hidden="true">delete_outline</mat-icon>
                        </button>
                      }
                    </mat-card-actions>
                  </mat-card>
                }
              </div>
            }
          </div>
        </mat-tab>

        <mat-tab label="Журнал присутності">
          <div class="tab-content">
            <app-attendance-journal
              [selectedGroupId]="activeGroupId()"
              [selectedMonth]="activeMonth()"
              (groupChange)="activeGroupId.set($event)"
              (monthChange)="activeMonth.set($event)"
            />
          </div>
        </mat-tab>

        @if (auth.canViewAttendanceReport()) {
          <mat-tab label="Загальний звіт">
            <div class="tab-content">
              <app-attendance-report />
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
      gap: 16px;
    }

    .only-mine-toggle {
      margin-bottom: 16px;
    }

    .groups-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(330px, 1fr));
      gap: 16px;
    }

    .group-card {
      border-radius: 12px;
      display: flex;
      flex-direction: column;
    }

    .group-body {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding-top: 10px;
      flex: 1 1 auto;
    }

    .badges-row {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .group-desc {
      margin: 0;
      font-size: 0.87rem;
      line-height: 1.45;
      color: var(--crm-text);
    }

    .group-meta {
      display: flex;
      flex-direction: column;
      gap: 5px;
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

    .roster-block {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .card-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      padding: 8px 12px 12px;
    }
  `,
})
export class GroupsComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly store = inject(CrmStoreService);
  protected readonly auth = inject(AuthService);

  protected readonly currentMonth = formatIsoMonthLocal();
  protected readonly selectedTabIndex = signal(0);
  protected readonly activeGroupId = signal('');
  protected readonly activeMonth = signal(this.currentMonth);
  protected readonly searchTerm = signal('');
  protected readonly coachFilter = signal('all');
  protected readonly statusFilter = signal<'active' | 'archived' | 'all'>('active');
  protected readonly onlyMine = signal(false);

  protected readonly hasActiveFilters = computed(
    () =>
      this.searchTerm().trim().length > 0 ||
      this.coachFilter() !== 'all' ||
      this.statusFilter() !== 'active' ||
      this.onlyMine(),
  );

  protected readonly accessNoticeText = computed(() => {
    const parts: string[] = [];
    parts.push(
      this.auth.hasOwnGroupsScopeOnly()
        ? 'Ви бачите лише власні закріплені групи'
        : 'Ви бачите усі групи клубу',
    );
    parts.push(
      this.auth.hasOwnGroupStudentsScopeOnly()
        ? 'та лише власних учнів у них'
        : 'та всіх учнів у складі груп',
    );
    const periodPart = this.auth.isAttendanceRestrictedToCurrentMonth()
      ? 'Відмітка присутності дозволена лише за поточний місяць.'
      : 'Відмітка присутності дозволена за будь-який місяць.';
    return `${parts.join(' ')}. ${periodPart}`;
  });

  private readonly coachMap = computed(
    () => new Map(this.store.coaches().map((coach) => [coach.id, coach.fullName])),
  );

  private readonly athleteMap = computed(
    () => new Map(this.store.athletes().map((ath) => [ath.id, ath])),
  );

  private readonly statsMap = computed(() => {
    const map = new Map<string, { readonly sessionsCount: number; readonly rate: number }>();
    const sessions = this.store.attendanceSessions();
    const athletes = this.athleteMap();
    for (const group of this.store.trainingGroups()) {
      const visibleAthleteIds = group.athleteIds.filter((id) => {
        const ath = athletes.get(id);
        return Boolean(ath && this.auth.canViewAthleteInGroup(ath));
      });
      const visibleSet = new Set(visibleAthleteIds);
      const filteredGroup: TrainingGroup = { ...group, athleteIds: visibleAthleteIds };
      const groupSessions = sessions
        .filter((s) => s.groupId === group.id)
        .map((s) => ({
          ...s,
          records: s.records.filter((r) => visibleSet.has(r.athleteId)),
        }));
      const overall = computeOverallAttendanceSummary(
        groupSessions,
        [filteredGroup],
        this.store.monthlyAmounts(),
      );
      map.set(group.id, {
        sessionsCount: overall.sessionsCount,
        rate: overall.summary.attendanceRate,
      });
    }
    return map;
  });

  protected readonly filteredGroups = computed(() => {
    const query = this.searchTerm().trim().toLowerCase();
    const coachId = !this.auth.hasOwnGroupsScopeOnly() ? this.coachFilter() : 'all';
    const status = this.statusFilter();
    const mineOnly =
      !this.auth.isHeadAdmin() && !this.auth.hasOwnGroupsScopeOnly() && this.onlyMine();

    return this.store
      .trainingGroups()
      .filter((group) => {
        if (!this.auth.canViewGroup(group)) {
          return false;
        }
        if (mineOnly && !this.auth.isAssignedToGroup(group)) {
          return false;
        }
        if (coachId !== 'all' && !group.coachIds.includes(coachId)) {
          return false;
        }
        if (status === 'active' && !group.active) {
          return false;
        }
        if (status === 'archived' && group.active) {
          return false;
        }
        if (
          query &&
          !group.name.toLowerCase().includes(query) &&
          !group.gymLocation.toLowerCase().includes(query) &&
          !group.schedule.toLowerCase().includes(query)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aMine = this.auth.isAssignedToGroup(a) ? 1 : 0;
        const bMine = this.auth.isAssignedToGroup(b) ? 1 : 0;
        if (bMine !== aMine) {
          return bMine - aMine;
        }
        if (a.active !== b.active) {
          return a.active ? -1 : 1;
        }
        return a.name.localeCompare(b.name, 'uk');
      });
  });

  constructor() {
    effect(() => {
      if (!this.auth.canViewAttendanceReport() && this.selectedTabIndex() > 1) {
        this.selectedTabIndex.set(0);
      }
    });
  }

  protected onSearchInput(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement) {
      this.searchTerm.set(target.value);
    }
  }

  protected resetFilters(): void {
    this.searchTerm.set('');
    this.coachFilter.set('all');
    this.statusFilter.set('active');
    this.onlyMine.set(false);
  }

  protected coachNames(group: TrainingGroup): string {
    return (
      group.coachIds
        .map((id) => this.coachMap().get(id))
        .filter((name): name is string => Boolean(name))
        .join(', ') || 'Не призначено'
    );
  }

  protected visibleAthleteNames(group: TrainingGroup): readonly string[] {
    return group.athleteIds
      .map((id) => this.athleteMap().get(id))
      .filter(
        (ath): ath is NonNullable<typeof ath> =>
          ath !== undefined && this.auth.canViewAthleteInGroup(ath),
      )
      .map((ath) => ath.fullName);
  }

  protected athletePreview(group: TrainingGroup): readonly string[] {
    return this.visibleAthleteNames(group).slice(0, 5);
  }

  protected groupStats(groupId: string): { readonly sessionsCount: number; readonly rate: number } {
    return this.statsMap().get(groupId) ?? { sessionsCount: 0, rate: 0 };
  }

  protected openJournal(group: TrainingGroup): void {
    this.activeGroupId.set(group.id);
    this.selectedTabIndex.set(1);
  }

  protected openCreateDialog(): void {
    const ref = this.dialog.open<GroupDialogComponent, GroupDialogData, TrainingGroupPayload>(
      GroupDialogComponent,
      { data: { group: null }, maxWidth: '600px' },
    );
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((payload) => {
        if (!payload) {
          return;
        }
        void this.handleCreateGroup(payload);
      });
  }

  protected openEditDialog(group: TrainingGroup): void {
    const ref = this.dialog.open<GroupDialogComponent, GroupDialogData, TrainingGroupPayload>(
      GroupDialogComponent,
      { data: { group }, maxWidth: '600px' },
    );
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((payload) => {
        if (!payload) {
          return;
        }
        void this.handleUpdateGroup(group.id, payload);
      });
  }

  protected toggleActive(group: TrainingGroup): void {
    void this.handleToggleActive(group);
  }

  protected deleteGroup(group: TrainingGroup): void {
    const ref = this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(
      ConfirmDialogComponent,
      {
        data: {
          title: 'Видалити групу?',
          message: `Групу «${group.name}» та всю історію її відвідуваності буде видалено без можливості відновлення.`,
          confirmLabel: 'Видалити',
          destructive: true,
        },
      },
    );
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (!confirmed) {
          return;
        }
        void this.handleDeleteGroup(group);
      });
  }

  private async handleCreateGroup(payload: TrainingGroupPayload): Promise<void> {
    const res = await this.store.addGroup(payload);
    this.snackBar.open(res.ok ? 'Групу успішно створено.' : (res.error ?? 'Помилка.'), 'OK', {
      duration: 3000,
    });
  }

  private async handleUpdateGroup(groupId: string, payload: TrainingGroupPayload): Promise<void> {
    const res = await this.store.updateGroup(groupId, payload);
    this.snackBar.open(res.ok ? 'Дані групи оновлено.' : (res.error ?? 'Помилка.'), 'OK', {
      duration: 3000,
    });
  }

  private async handleToggleActive(group: TrainingGroup): Promise<void> {
    const res = await this.store.toggleGroupActive(group.id);
    const msg = group.active ? 'Групу перенесено в архів.' : 'Групу активовано.';
    this.snackBar.open(res.ok ? msg : (res.error ?? 'Помилка.'), 'OK', { duration: 2800 });
  }

  private async handleDeleteGroup(group: TrainingGroup): Promise<void> {
    const res = await this.store.deleteGroup(group.id);
    this.snackBar.open(
      res.ok ? `Групу «${group.name}» видалено.` : (res.error ?? 'Помилка.'),
      'OK',
      { duration: 3000 },
    );
  }
}
