import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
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
  formatIsoMonthLocal,
  formatMonthLabelUk,
  shiftIsoMonth,
} from '../../core/utils/attendance.util';
import { BeltBadgeComponent } from '../../shared/components/belt-badge/belt-badge.component';

@Component({
  selector: 'app-attendance-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatTableModule,
    BeltBadgeComponent,
  ],
  template: `
    <div class="report-stack">
      <div class="print-only print-header">
        <h2>Загальний звіт відвідуваності — Клуб «Сонсуквон» ITF</h2>
        <p>Період: {{ periodLabel() }} · Сформував(ла): {{ auth.currentUser()?.name }}</p>
      </div>

      <section class="surface-card report-controls no-print">
        <div class="preset-row">
          <span class="cell-secondary">Швидкий період:</span>
          <button
            mat-stroked-button
            type="button"
            [class.preset-active]="monthFilter() === 'all'"
            (click)="monthFilter.set('all')"
          >
            Усі місяці
          </button>
          <button
            mat-stroked-button
            type="button"
            [class.preset-active]="monthFilter() === currentMonth"
            (click)="monthFilter.set(currentMonth)"
          >
            Поточний місяць
          </button>
          <button
            mat-stroked-button
            type="button"
            [class.preset-active]="monthFilter() === previousMonth"
            (click)="monthFilter.set(previousMonth)"
          >
            Минулий місяць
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
            <mat-label>Місяць</mat-label>
            <mat-select [value]="monthFilter()" (selectionChange)="monthFilter.set($event.value)">
              <mat-option value="all">Усі місяці</mat-option>
              @for (month of availableMonths(); track month) {
                <mat-option [value]="month">{{ formatMonth(month) }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline" class="filter-field">
            <mat-label>Група</mat-label>
            <mat-select [value]="groupFilter()" (selectionChange)="groupFilter.set($event.value)">
              <mat-option value="all">Усі групи</mat-option>
              @for (group of accessibleGroups(); track group.id) {
                <mat-option [value]="group.id">{{ group.name }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          @if (!auth.hasOwnGroupsScopeOnly()) {
            <mat-form-field appearance="outline" class="filter-field">
              <mat-label>Тренер</mat-label>
              <mat-select [value]="coachFilter()" (selectionChange)="coachFilter.set($event.value)">
                <mat-option value="all">Усі тренери</mat-option>
                @for (coach of store.coaches(); track coach.id) {
                  <mat-option [value]="coach.id">{{ coach.fullName }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          }
        </div>
      </section>

      <section class="kpi-grid" aria-label="Зведені показники відвідуваності">
        <div class="kpi-card">
          <span class="kpi-label">
            <mat-icon aria-hidden="true">event_available</mat-icon>
            Проведено тренувань
          </span>
          <span class="kpi-value">{{ overall().sessionsCount }}</span>
          <span class="kpi-sub">Період: {{ periodLabel() }}</span>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">
            <mat-icon aria-hidden="true">check_circle</mat-icon>
            Усього відвідувань
          </span>
          <span class="kpi-value">{{ overall().summary.present + overall().summary.late }}</span>
          <span class="kpi-sub">З {{ overall().summary.total }} можливих</span>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">
            <mat-icon aria-hidden="true">analytics</mat-icon>
            Середня відвідуваність
          </span>
          <span class="kpi-value">{{ overall().summary.attendanceRate }}%</span>
          <span class="kpi-sub">По проведених тренуваннях</span>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">
            <mat-icon aria-hidden="true">payments</mat-icon>
            Загальна сума
          </span>
          <span class="kpi-value">{{ overall().totalAmount }} грн</span>
          <span class="kpi-sub">Із урахуванням ручних правок</span>
        </div>
      </section>

      <section class="surface-card">
        <div class="section-header">
          <h3 class="section-title">Зведення по групах</h3>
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
                  <div class="cell-secondary">
                    {{ row.group.schedule }} · {{ row.group.sessionPrice }} грн/трен.
                  </div>
                </td>
              </ng-container>

              <ng-container matColumnDef="coaches">
                <th mat-header-cell *matHeaderCellDef>Закріплені тренери</th>
                <td mat-cell *matCellDef="let row">{{ row.coachNames.join(', ') || '—' }}</td>
              </ng-container>

              <ng-container matColumnDef="sessions">
                <th mat-header-cell *matHeaderCellDef>Тренувань</th>
                <td mat-cell *matCellDef="let row">{{ row.sessionsCount }}</td>
              </ng-container>

              <ng-container matColumnDef="attended">
                <th mat-header-cell *matHeaderCellDef>К-ть трен</th>
                <td mat-cell *matCellDef="let row">{{ row.summary.present + row.summary.late }}</td>
              </ng-container>

              <ng-container matColumnDef="rate">
                <th mat-header-cell *matHeaderCellDef>Відвідуваність</th>
                <td mat-cell *matCellDef="let row">
                  <div class="rate-cell">
                    <div class="rate-bar" aria-hidden="true">
                      <div class="rate-fill" [style.width.%]="row.summary.attendanceRate"></div>
                    </div>
                    <span class="points-pill">{{ row.summary.attendanceRate }}%</span>
                  </div>
                </td>
              </ng-container>

              <ng-container matColumnDef="amount">
                <th mat-header-cell *matHeaderCellDef>Сума (грн)</th>
                <td mat-cell *matCellDef="let row">
                  <strong>{{ row.totalAmount }} грн</strong>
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
          <h3 class="section-title">Зведення по тренерах</h3>
        </div>
        @if (coachRows().length === 0) {
          <div class="empty-state">
            <mat-icon aria-hidden="true">sports_martial_arts</mat-icon>
            <span>Немає тренерів для відображення.</span>
          </div>
        } @else {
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
                <th mat-header-cell *matHeaderCellDef>Тренувань</th>
                <td mat-cell *matCellDef="let row">{{ row.sessionsCount }}</td>
              </ng-container>

              <ng-container matColumnDef="attended">
                <th mat-header-cell *matHeaderCellDef>Відвідувань</th>
                <td mat-cell *matCellDef="let row">{{ row.summary.present + row.summary.late }}</td>
              </ng-container>

              <ng-container matColumnDef="rate">
                <th mat-header-cell *matHeaderCellDef>Відвідуваність</th>
                <td mat-cell *matCellDef="let row">
                  <span class="points-pill">{{ row.summary.attendanceRate }}%</span>
                </td>
              </ng-container>

              <ng-container matColumnDef="amount">
                <th mat-header-cell *matHeaderCellDef>Сума (грн)</th>
                <td mat-cell *matCellDef="let row">
                  <strong>{{ row.totalAmount }} грн</strong>
                </td>
              </ng-container>

              <tr mat-header-row *matHeaderRowDef="coachColumns"></tr>
              <tr mat-row *matRowDef="let row; columns: coachColumns"></tr>
            </table>
          </div>
        }
      </section>

      <section class="surface-card">
        <div class="section-header section-header-with-search">
          <h3 class="section-title">
            Деталізація по спортсменах ({{ filteredAthleteRows().length }})
          </h3>
          <mat-form-field appearance="outline" class="athlete-search no-print">
            <mat-label>Пошук спортсмена</mat-label>
            <mat-icon matPrefix aria-hidden="true">search</mat-icon>
            <input
              matInput
              [value]="athleteSearch()"
              (input)="onAthleteSearch($event)"
              placeholder="ПІБ спортсмена..."
            />
            @if (athleteSearch().length > 0) {
              <button
                mat-icon-button
                matSuffix
                type="button"
                aria-label="Очистити пошук спортсмена"
                (click)="athleteSearch.set('')"
              >
                <mat-icon aria-hidden="true">close</mat-icon>
              </button>
            }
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
              <ng-container matColumnDef="num">
                <th mat-header-cell *matHeaderCellDef>№</th>
                <td mat-cell *matCellDef="let row; let i = index">{{ i + 1 }}</td>
              </ng-container>

              <ng-container matColumnDef="athlete">
                <th mat-header-cell *matHeaderCellDef>ПІБ</th>
                <td mat-cell *matCellDef="let row">
                  <div class="cell-primary">{{ row.athlete.fullName }}</div>
                  <app-belt-badge [rank]="row.athlete.beltRank" [compact]="true" />
                </td>
              </ng-container>

              <ng-container matColumnDef="groups">
                <th mat-header-cell *matHeaderCellDef>Групи</th>
                <td mat-cell *matCellDef="let row">{{ row.groupNames.join(', ') }}</td>
              </ng-container>

              <ng-container matColumnDef="attended">
                <th mat-header-cell *matHeaderCellDef>К-ть трен</th>
                <td mat-cell *matCellDef="let row">
                  <strong>{{ row.summary.present + row.summary.late }}</strong>
                  <span class="cell-secondary"> / {{ row.sessionsCount }}</span>
                </td>
              </ng-container>

              <ng-container matColumnDef="rate">
                <th mat-header-cell *matHeaderCellDef>Відвідуваність</th>
                <td mat-cell *matCellDef="let row">
                  <span
                    class="status-badge"
                    [class.status-present]="row.summary.attendanceRate >= 80"
                    [class.status-late]="
                      row.summary.attendanceRate >= 60 && row.summary.attendanceRate < 80
                    "
                    [class.status-absent]="row.summary.attendanceRate < 60"
                  >
                    {{ row.summary.attendanceRate }}%
                  </span>
                </td>
              </ng-container>

              <ng-container matColumnDef="amount">
                <th mat-header-cell *matHeaderCellDef>Сума (грн)</th>
                <td mat-cell *matCellDef="let row">
                  <strong>{{ row.totalAmount }} грн</strong>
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

    .rate-bar {
      width: 72px;
      height: 8px;
      border-radius: 999px;
      background: var(--crm-surface-alt);
      overflow: hidden;
    }

    .rate-fill {
      height: 100%;
      background: var(--crm-navy);
      border-radius: 999px;
    }

    .print-only {
      display: none;
    }

    @media print {
      .print-only {
        display: block;
      }
      .print-header h2 {
        margin: 0 0 4px;
        font-size: 1.25rem;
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

  protected readonly currentMonth = formatIsoMonthLocal();
  protected readonly previousMonth = shiftIsoMonth(this.currentMonth, -1);

  protected readonly monthFilter = signal('all');
  protected readonly groupFilter = signal('all');
  protected readonly coachFilter = signal('all');
  protected readonly athleteSearch = signal('');

  protected readonly formatMonth = formatMonthLabelUk;

  protected readonly groupColumns: readonly string[] = [
    'group',
    'coaches',
    'sessions',
    'attended',
    'rate',
    'amount',
  ];
  protected readonly coachColumns: readonly string[] = [
    'coach',
    'groups',
    'sessions',
    'attended',
    'rate',
    'amount',
  ];
  protected readonly athleteColumns: readonly string[] = [
    'num',
    'athlete',
    'groups',
    'attended',
    'rate',
    'amount',
  ];

  protected readonly availableMonths = computed(() => {
    const months = new Set<string>([this.currentMonth, this.previousMonth]);
    for (const session of this.store.attendanceSessions()) {
      months.add(session.month);
    }
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  });

  protected readonly accessibleGroups = computed(() =>
    this.store.trainingGroups().filter((group) => this.auth.canViewGroup(group)),
  );

  private readonly accessibleAthletes = computed(() =>
    this.store.athletes().filter((athlete) => this.auth.canViewAthleteInGroup(athlete)),
  );

  private readonly filteredGroups = computed(() =>
    this.accessibleGroups()
      .filter((group) => {
        if (this.groupFilter() !== 'all' && group.id !== this.groupFilter()) {
          return false;
        }
        if (this.coachFilter() !== 'all' && !group.coachIds.includes(this.coachFilter())) {
          return false;
        }
        return true;
      })
      .map((group) => ({
        ...group,
        athleteIds: group.athleteIds.filter((id) => {
          const ath = this.store.getAthleteById(id);
          return Boolean(ath && this.auth.canViewAthleteInGroup(ath));
        }),
      })),
  );

  protected readonly filteredSessions = computed(() => {
    const allowedGroupIds = new Set(this.filteredGroups().map((g) => g.id));
    const allowedAthleteIds = new Set(this.accessibleAthletes().map((a) => a.id));
    const scopedSessions = this.store
      .attendanceSessions()
      .filter((session) => allowedGroupIds.has(session.groupId))
      .map((session) => ({
        ...session,
        records: session.records.filter((rec) => allowedAthleteIds.has(rec.athleteId)),
      }));
    return filterAttendanceSessions(scopedSessions, this.filteredGroups(), {
      month: this.monthFilter(),
      groupId: this.groupFilter(),
      coachId: this.coachFilter(),
    });
  });

  protected readonly overall = computed(() =>
    computeOverallAttendanceSummary(
      this.filteredSessions(),
      this.filteredGroups(),
      this.store.monthlyAmounts(),
    ),
  );

  protected readonly groupRows = computed(() =>
    computeGroupAttendanceReport(
      this.filteredGroups(),
      this.store.coaches(),
      this.filteredSessions(),
      this.store.monthlyAmounts(),
    ),
  );

  protected readonly coachRows = computed(() => {
    const coaches =
      this.coachFilter() === 'all'
        ? this.store.coaches()
        : this.store.coaches().filter((coach) => coach.id === this.coachFilter());
    return computeCoachAttendanceReport(
      coaches,
      this.filteredGroups(),
      this.filteredSessions(),
      this.store.monthlyAmounts(),
    );
  });

  protected readonly athleteRows = computed(() =>
    computeAthleteAttendanceReport(
      this.accessibleAthletes(),
      this.filteredGroups(),
      this.filteredSessions(),
      this.store.monthlyAmounts(),
    ),
  );

  protected readonly filteredAthleteRows = computed(() => {
    const query = this.athleteSearch().trim().toLowerCase();
    if (!query) {
      return this.athleteRows();
    }
    return this.athleteRows().filter((row) => row.athlete.fullName.toLowerCase().includes(query));
  });

  protected readonly periodLabel = computed(() => formatMonthLabelUk(this.monthFilter()));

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
