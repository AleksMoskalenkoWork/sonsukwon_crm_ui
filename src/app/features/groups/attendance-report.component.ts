import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';

import { AuthService } from '../../core/services/auth.service';
import { CrmStoreService } from '../../core/services/crm-store.service';
import {
  buildAttendanceReportCsv,
  computeAthleteAttendanceReport,
  computeCoachAttendanceReport,
  computeGroupAttendanceReport,
  computeOverallAttendanceSummary,
  filterAttendanceSessions,
  formatIsoDateLocal,
} from '../../core/utils/attendance.util';
import { BeltBadgeComponent } from '../../shared/components/belt-badge/belt-badge.component';

type PeriodPreset = 'all' | 'this_month' | 'last_month' | 'last_30_days';

@Component({
  selector: 'app-attendance-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    MatTableModule,
    BeltBadgeComponent,
  ],
  template: `
    <div class="report-stack">
      <div class="print-only print-header">
        <p class="print-title">Загальний звіт відвідуваності — Клуб «Сонсуквон» ITF</p>
        <p>Період: {{ periodLabel() }} · Сформував(ла): {{ auth.currentUser()?.name }}</p>
      </div>

      <section class="surface-card report-controls no-print">
        <div class="preset-row">
          <span class="cell-secondary">Швидкий період:</span>
          <button
            mat-stroked-button
            type="button"
            [class.preset-active]="activePreset() === 'all'"
            (click)="applyPreset('all')"
          >
            Увесь період
          </button>
          <button
            mat-stroked-button
            type="button"
            [class.preset-active]="activePreset() === 'this_month'"
            (click)="applyPreset('this_month')"
          >
            Поточний місяць
          </button>
          <button
            mat-stroked-button
            type="button"
            [class.preset-active]="activePreset() === 'last_month'"
            (click)="applyPreset('last_month')"
          >
            Минулий місяць
          </button>
          <button
            mat-stroked-button
            type="button"
            [class.preset-active]="activePreset() === 'last_30_days'"
            (click)="applyPreset('last_30_days')"
          >
            Останні 30 днів
          </button>
          <span class="spacer"></span>
          <button
            mat-stroked-button
            type="button"
            [disabled]="filteredSessions().length === 0"
            (click)="exportCsv()"
          >
            <mat-icon aria-hidden="true">download</mat-icon>
            Експорт CSV
          </button>
          <button mat-flat-button type="button" (click)="printReport()">
            <mat-icon aria-hidden="true">print</mat-icon>
            Друк звіту
          </button>
        </div>

        <div class="filter-fields-row">
          <mat-form-field appearance="outline" class="filter-field">
            <mat-label>Дата з</mat-label>
            <input
              matInput
              type="date"
              [value]="dateFrom()"
              (change)="onDateFromChange($event)"
            />
          </mat-form-field>

          <mat-form-field appearance="outline" class="filter-field">
            <mat-label>Дата по</mat-label>
            <input
              matInput
              type="date"
              [value]="dateTo()"
              (change)="onDateToChange($event)"
            />
          </mat-form-field>

          <mat-form-field appearance="outline" class="filter-field">
            <mat-label>Група</mat-label>
            <mat-select [value]="groupFilter()" (selectionChange)="groupFilter.set($event.value)">
              <mat-option value="all">Усі групи</mat-option>
              @for (group of store.trainingGroups(); track group.id) {
                <mat-option [value]="group.id">{{ group.name }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline" class="filter-field">
            <mat-label>Тренер</mat-label>
            <mat-select [value]="coachFilter()" (selectionChange)="coachFilter.set($event.value)">
              <mat-option value="all">Усі тренери</mat-option>
              @for (coach of store.coaches(); track coach.id) {
                <mat-option [value]="coach.id">{{ coach.fullName }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        </div>
      </section>

      <section class="kpi-grid" aria-label="Зведені показники відвідуваності">
        <mat-card class="kpi-card" appearance="outlined">
          <span class="kpi-label">
            <mat-icon aria-hidden="true">event_available</mat-icon>
            Проведено занять
          </span>
          <span class="kpi-value">{{ overall().sessionsCount }}</span>
          <span class="kpi-sub">Усього відміток: {{ overall().summary.total }}</span>
        </mat-card>

        <mat-card class="kpi-card" appearance="outlined">
          <span class="kpi-label">
            <mat-icon aria-hidden="true">analytics</mat-icon>
            Середня відвідуваність
          </span>
          <span class="kpi-value">{{ overall().summary.attendanceRate }}%</span>
          <span class="kpi-sub">Присутні + запізнення</span>
        </mat-card>

        <mat-card class="kpi-card" appearance="outlined">
          <span class="kpi-label">
            <mat-icon aria-hidden="true">check_circle</mat-icon>
            Присутні / Запізнення
          </span>
          <span class="kpi-value">{{ overall().summary.present + overall().summary.late }}</span>
          <span class="kpi-sub">
            Прис.: {{ overall().summary.present }} · Запізн.: {{ overall().summary.late }}
          </span>
        </mat-card>

        <mat-card class="kpi-card" appearance="outlined">
          <span class="kpi-label">
            <mat-icon aria-hidden="true">cancel</mat-icon>
            Поважна / Відсутні
          </span>
          <span class="kpi-value">{{ overall().summary.excused + overall().summary.absent }}</span>
          <span class="kpi-sub">
            Поважна: {{ overall().summary.excused }} · Відсутні: {{ overall().summary.absent }}
          </span>
        </mat-card>
      </section>

      <section class="surface-card">
        <div class="section-header">
          <h2 class="section-title">Зведення по групах</h2>
        </div>
        @if (groupRows().length === 0) {
          <div class="empty-state">
            <mat-icon aria-hidden="true">group_work</mat-icon>
            <span>Немає груп для відображення.</span>
          </div>
        } @else {
          <div class="table-wrapper">
            <table
              mat-table
              [dataSource]="groupRows()"
              class="data-table"
              aria-label="Зведення відвідуваності по групах"
            >
              <ng-container matColumnDef="group">
                <th mat-header-cell *matHeaderCellDef>Група</th>
                <td mat-cell *matCellDef="let row">
                  <div class="cell-primary">{{ row.group.name }}</div>
                  <div class="cell-secondary">{{ row.group.schedule }}</div>
                </td>
              </ng-container>

              <ng-container matColumnDef="coaches">
                <th mat-header-cell *matHeaderCellDef>Закріплені тренери</th>
                <td mat-cell *matCellDef="let row">{{ row.coachNames.join(', ') || '—' }}</td>
              </ng-container>

              <ng-container matColumnDef="sessions">
                <th mat-header-cell *matHeaderCellDef>Занять</th>
                <td mat-cell *matCellDef="let row">{{ row.sessionsCount }}</td>
              </ng-container>

              <ng-container matColumnDef="present">
                <th mat-header-cell *matHeaderCellDef>Прис.</th>
                <td mat-cell *matCellDef="let row">{{ row.summary.present }}</td>
              </ng-container>

              <ng-container matColumnDef="late">
                <th mat-header-cell *matHeaderCellDef>Запізн.</th>
                <td mat-cell *matCellDef="let row">{{ row.summary.late }}</td>
              </ng-container>

              <ng-container matColumnDef="excused">
                <th mat-header-cell *matHeaderCellDef>Поважн.</th>
                <td mat-cell *matCellDef="let row">{{ row.summary.excused }}</td>
              </ng-container>

              <ng-container matColumnDef="absent">
                <th mat-header-cell *matHeaderCellDef>Відс.</th>
                <td mat-cell *matCellDef="let row">{{ row.summary.absent }}</td>
              </ng-container>

              <ng-container matColumnDef="rate">
                <th mat-header-cell *matHeaderCellDef>Відвідуваність</th>
                <td mat-cell *matCellDef="let row">
                  <div class="rate-cell">
                    <mat-progress-bar
                      class="rate-progress"
                      mode="determinate"
                      [value]="row.summary.attendanceRate"
                      [attr.aria-label]="'Відвідуваність ' + row.group.name + ': ' + row.summary.attendanceRate + '%'"
                    />
                    <span class="points-pill">{{ row.summary.attendanceRate }}%</span>
                  </div>
                </td>
              </ng-container>

              <tr mat-header-row *matHeaderRowDef="groupColumns"></tr>
              <tr mat-row *matRowDef="let row; columns: groupColumns"></tr>
            </table>
          </div>
        }
      </section>

      <section class="surface-card">
        <div class="section-header">
          <h2 class="section-title">Зведення по тренерах</h2>
        </div>
        <div class="table-wrapper">
          <table
            mat-table
            [dataSource]="coachRows()"
            class="data-table"
            aria-label="Зведення відвідуваності по тренерах"
          >
            <ng-container matColumnDef="coach">
              <th mat-header-cell *matHeaderCellDef>Тренер</th>
              <td mat-cell *matCellDef="let row">
                <div class="cell-primary">{{ row.coach.fullName }}</div>
                <app-belt-badge [rank]="row.coach.beltRank" [compact]="true" />
              </td>
            </ng-container>

            <ng-container matColumnDef="groups">
              <th mat-header-cell *matHeaderCellDef>Закріплені групи</th>
              <td mat-cell *matCellDef="let row">
                <div>{{ row.assignedGroupsCount }}</div>
                <div class="cell-secondary">{{ row.assignedGroupNames.join(', ') || '—' }}</div>
              </td>
            </ng-container>

            <ng-container matColumnDef="sessions">
              <th mat-header-cell *matHeaderCellDef>Занять у групах</th>
              <td mat-cell *matCellDef="let row">{{ row.sessionsCount }}</td>
            </ng-container>

            <ng-container matColumnDef="attended">
              <th mat-header-cell *matHeaderCellDef>Присутні / Запізн.</th>
              <td mat-cell *matCellDef="let row">
                {{ row.summary.present }} / {{ row.summary.late }}
              </td>
            </ng-container>

            <ng-container matColumnDef="missed">
              <th mat-header-cell *matHeaderCellDef>Поважна / Відсутні</th>
              <td mat-cell *matCellDef="let row">
                {{ row.summary.excused }} / {{ row.summary.absent }}
              </td>
            </ng-container>

            <ng-container matColumnDef="rate">
              <th mat-header-cell *matHeaderCellDef>Відвідуваність</th>
              <td mat-cell *matCellDef="let row">
                <span class="points-pill">{{ row.summary.attendanceRate }}%</span>
              </td>
            </ng-container>

            <tr mat-header-row *matHeaderRowDef="coachColumns"></tr>
            <tr mat-row *matRowDef="let row; columns: coachColumns"></tr>
          </table>
        </div>
      </section>

      <section class="surface-card">
        <div class="section-header section-header-with-search">
          <h2 class="section-title">Деталізація по спортсменах ({{ filteredAthleteRows().length }})</h2>
          <mat-form-field appearance="outline" class="athlete-search no-print">
            <mat-label>Пошук спортсмена</mat-label>
            <mat-icon matPrefix aria-hidden="true">search</mat-icon>
            <input
              matInput
              [value]="athleteSearch()"
              (input)="onAthleteSearch($event)"
              placeholder="ПІБ спортсмена..."
            />
          </mat-form-field>
        </div>
        @if (filteredAthleteRows().length === 0) {
          <div class="empty-state">
            <mat-icon aria-hidden="true">person_search</mat-icon>
            <span>За обраним періодом та фільтрами немає відміток присутності.</span>
          </div>
        } @else {
          <div class="table-wrapper">
            <table
              mat-table
              [dataSource]="filteredAthleteRows()"
              class="data-table"
              aria-label="Деталізація відвідуваності по спортсменах"
            >
              <ng-container matColumnDef="athlete">
                <th mat-header-cell *matHeaderCellDef>Спортсмен</th>
                <td mat-cell *matCellDef="let row">
                  <div class="cell-primary">{{ row.athlete.fullName }}</div>
                  <app-belt-badge [rank]="row.athlete.beltRank" [compact]="true" />
                </td>
              </ng-container>

              <ng-container matColumnDef="groups">
                <th mat-header-cell *matHeaderCellDef>Групи</th>
                <td mat-cell *matCellDef="let row">{{ row.groupNames.join(', ') }}</td>
              </ng-container>

              <ng-container matColumnDef="sessions">
                <th mat-header-cell *matHeaderCellDef>Занять</th>
                <td mat-cell *matCellDef="let row">{{ row.sessionsCount }}</td>
              </ng-container>

              <ng-container matColumnDef="present">
                <th mat-header-cell *matHeaderCellDef>Прис.</th>
                <td mat-cell *matCellDef="let row">{{ row.summary.present }}</td>
              </ng-container>

              <ng-container matColumnDef="late">
                <th mat-header-cell *matHeaderCellDef>Запізн.</th>
                <td mat-cell *matCellDef="let row">{{ row.summary.late }}</td>
              </ng-container>

              <ng-container matColumnDef="excused">
                <th mat-header-cell *matHeaderCellDef>Поважн.</th>
                <td mat-cell *matCellDef="let row">{{ row.summary.excused }}</td>
              </ng-container>

              <ng-container matColumnDef="absent">
                <th mat-header-cell *matHeaderCellDef>Відс.</th>
                <td mat-cell *matCellDef="let row">{{ row.summary.absent }}</td>
              </ng-container>

              <ng-container matColumnDef="rate">
                <th mat-header-cell *matHeaderCellDef>Відвідуваність</th>
                <td mat-cell *matCellDef="let row">
                  <span
                    class="status-badge"
                    [class.status-present]="row.summary.attendanceRate >= 80"
                    [class.status-late]="row.summary.attendanceRate >= 60 && row.summary.attendanceRate < 80"
                    [class.status-absent]="row.summary.attendanceRate < 60"
                  >
                    {{ row.summary.attendanceRate }}%
                  </span>
                </td>
              </ng-container>

              <tr mat-header-row *matHeaderRowDef="athleteColumns"></tr>
              <tr mat-row *matRowDef="let row; columns: athleteColumns"></tr>
            </table>
          </div>
        }
      </section>
    </div>
  `,
  styles: `
    .report-stack {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .report-controls {
      padding: 14px 16px 4px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .preset-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .preset-active {
      background: var(--crm-info-bg);
      color: var(--crm-info-fg);
    }

    .spacer {
      flex: 1 1 auto;
    }

    .filter-fields-row {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }

    .section-header {
      padding: 14px 16px;
      border-bottom: 1px solid var(--crm-border);
    }

    .section-header-with-search {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-bottom: 6px;
    }

    .section-title {
      margin: 0;
      font-size: 1rem;
      font-weight: 700;
      color: var(--crm-navy);
    }

    .athlete-search {
      min-width: 220px;
      max-width: 300px;
    }

    .rate-cell {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .rate-progress {
      width: 72px;
      --mat-progress-bar-active-indicator-color: var(--crm-navy);
      --mat-progress-bar-track-color: var(--crm-surface-alt);
    }

    .print-only {
      display: none;
    }

    @media print {
      .print-only {
        display: block;
      }
      .print-title {
        margin: 0 0 4px;
        font-size: 1.25rem;
        font-weight: 700;
      }
      .print-header p {
        margin: 0;
        color: #4d5c73;
      }
    }
  `,
})
export class AttendanceReportComponent {
  private readonly snackBar = inject(MatSnackBar);

  protected readonly store = inject(CrmStoreService);
  protected readonly auth = inject(AuthService);

  protected readonly dateFrom = signal('');
  protected readonly dateTo = signal('');
  protected readonly groupFilter = signal('all');
  protected readonly coachFilter = signal('all');
  protected readonly athleteSearch = signal('');
  protected readonly activePreset = signal<PeriodPreset>('all');

  protected readonly groupColumns: readonly string[] = [
    'group',
    'coaches',
    'sessions',
    'present',
    'late',
    'excused',
    'absent',
    'rate',
  ];
  protected readonly coachColumns: readonly string[] = [
    'coach',
    'groups',
    'sessions',
    'attended',
    'missed',
    'rate',
  ];
  protected readonly athleteColumns: readonly string[] = [
    'athlete',
    'groups',
    'sessions',
    'present',
    'late',
    'excused',
    'absent',
    'rate',
  ];

  protected readonly filteredSessions = computed(() =>
    filterAttendanceSessions(this.store.attendanceSessions(), this.store.trainingGroups(), {
      dateFrom: this.dateFrom(),
      dateTo: this.dateTo(),
      groupId: this.groupFilter(),
      coachId: this.coachFilter(),
    }),
  );

  protected readonly overall = computed(() =>
    computeOverallAttendanceSummary(this.filteredSessions()),
  );

  protected readonly groupRows = computed(() => {
    const groups = this.store.trainingGroups().filter((group) => {
      if (this.groupFilter() !== 'all' && group.id !== this.groupFilter()) {
        return false;
      }
      if (this.coachFilter() !== 'all' && !group.coachIds.includes(this.coachFilter())) {
        return false;
      }
      return true;
    });
    return computeGroupAttendanceReport(groups, this.store.coaches(), this.filteredSessions());
  });

  protected readonly coachRows = computed(() => {
    const coaches =
      this.coachFilter() === 'all'
        ? this.store.coaches()
        : this.store.coaches().filter((coach) => coach.id === this.coachFilter());
    return computeCoachAttendanceReport(
      coaches,
      this.store.trainingGroups(),
      this.filteredSessions(),
    );
  });

  protected readonly athleteRows = computed(() =>
    computeAthleteAttendanceReport(
      this.store.athletes(),
      this.store.trainingGroups(),
      this.filteredSessions(),
    ),
  );

  protected readonly filteredAthleteRows = computed(() => {
    const query = this.athleteSearch().trim().toLowerCase();
    if (!query) {
      return this.athleteRows();
    }
    return this.athleteRows().filter((row) => row.athlete.fullName.toLowerCase().includes(query));
  });

  protected readonly periodLabel = computed(() => {
    const from = this.dateFrom();
    const to = this.dateTo();
    if (!from && !to) {
      return 'Увесь період';
    }
    if (from && to) {
      return `${from} — ${to}`;
    }
    return from ? `від ${from}` : `до ${to}`;
  });

  protected applyPreset(preset: PeriodPreset): void {
    this.activePreset.set(preset);
    const now = new Date();
    if (preset === 'all') {
      this.dateFrom.set('');
      this.dateTo.set('');
      return;
    }
    if (preset === 'this_month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      this.dateFrom.set(formatIsoDateLocal(start));
      this.dateTo.set(formatIsoDateLocal(end));
      return;
    }
    if (preset === 'last_month') {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      this.dateFrom.set(formatIsoDateLocal(start));
      this.dateTo.set(formatIsoDateLocal(end));
      return;
    }
    const start = new Date(now);
    start.setDate(now.getDate() - 29);
    this.dateFrom.set(formatIsoDateLocal(start));
    this.dateTo.set(formatIsoDateLocal(now));
  }

  protected onDateFromChange(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement) {
      this.dateFrom.set(target.value);
      this.activePreset.set('all');
    }
  }

  protected onDateToChange(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement) {
      this.dateTo.set(target.value);
      this.activePreset.set('all');
    }
  }

  protected onAthleteSearch(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement) {
      this.athleteSearch.set(target.value);
    }
  }

  protected exportCsv(): void {
    const csv = buildAttendanceReportCsv(
      this.periodLabel(),
      this.overall(),
      this.groupRows(),
      this.coachRows(),
      this.athleteRows(),
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `zvit-vidviduvanosti-${formatIsoDateLocal()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    this.snackBar.open('CSV-звіт сформовано та завантажено.', 'OK', { duration: 2800 });
  }

  protected printReport(): void {
    window.print();
  }
}
