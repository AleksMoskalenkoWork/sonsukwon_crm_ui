import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';

import { BeltRank } from '../../core/models/belt.model';
import {
  AttendanceSession,
  AttendanceStatus,
  AttendanceSummaryCounts,
  TrainingGroup,
} from '../../core/models/crm.models';
import { AuthService } from '../../core/services/auth.service';
import { CrmStoreService } from '../../core/services/crm-store.service';
import {
  ALL_ATTENDANCE_STATUSES,
  formatIsoDateLocal,
  summarizeAttendanceRecords,
} from '../../core/utils/attendance.util';
import { BeltBadgeComponent } from '../../shared/components/belt-badge/belt-badge.component';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../../shared/components/confirm-dialog/confirm-dialog.component';

interface DraftAttendanceRow {
  readonly athleteId: string;
  readonly fullName: string;
  readonly beltRank: BeltRank;
  readonly active: boolean;
  readonly removedFromRoster: boolean;
  readonly status: AttendanceStatus;
  readonly note: string;
}

@Component({
  selector: 'app-attendance-journal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatTableModule,
    BeltBadgeComponent,
  ],
  template: `
    <div class="journal-stack">
      <div class="filter-bar">
        <mat-form-field appearance="outline" class="filter-field-wide">
          <mat-label>Навчальна група</mat-label>
          <mat-select
            [value]="effectiveGroupId()"
            (selectionChange)="groupChange.emit($event.value)"
            aria-label="Оберіть навчальну групу"
          >
            @for (group of store.trainingGroups(); track group.id) {
              <mat-option [value]="group.id">
                {{ group.name }}{{ group.active ? '' : ' (архів)' }}{{ isAssigned(group) ? ' — моя' : '' }}
              </mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline" class="filter-field">
          <mat-label>Дата тренування</mat-label>
          <input
            matInput
            type="date"
            [value]="selectedDate()"
            (change)="onDateInput($event)"
            aria-label="Дата тренування"
          />
        </mat-form-field>

        <mat-form-field appearance="outline" class="filter-field-wide">
          <mat-label>Тема тренування</mat-label>
          <input
            matInput
            [value]="topic()"
            [disabled]="!canEdit()"
            (input)="onTopicInput($event)"
            placeholder="Наприклад: Туль та спарингові звʼязки"
            aria-label="Тема тренування"
          />
        </mat-form-field>
      </div>

      @if (selectedGroup(); as group) {
        @if (!canEdit()) {
          <div class="role-notice role-notice-warn" role="status">
            <mat-icon aria-hidden="true">lock</mat-icon>
            <span>
              @if (!group.active) {
                Група знаходиться в архіві — журнал доступний лише для перегляду.
              } @else {
                Ви не закріплені за цією групою. Відмічати присутність можуть лише закріплені тренери або Головний адмін.
              }
            </span>
          </div>
        }

        <section class="surface-card">
          <div class="sheet-toolbar">
            <div class="sheet-meta">
              @if (existingSession(); as sess) {
                <span class="status-badge status-approved">
                  <mat-icon class="badge-icon" aria-hidden="true">check_circle</mat-icon>
                  Збережено
                </span>
                <span class="cell-secondary">
                  Оновив(ла): {{ sess.markedByName }} ({{ sess.updatedAt | date: 'dd.MM.yyyy HH:mm' }})
                </span>
              } @else {
                <span class="status-badge status-pending">
                  <mat-icon class="badge-icon" aria-hidden="true">edit_note</mat-icon>
                  Новий запис (ще не збережено)
                </span>
              }
              @if (hasUnsavedChanges()) {
                <span class="status-badge status-info">Є незбережені зміни</span>
              }
            </div>

            <div class="sheet-actions">
              @if (canEdit() && draftRows().length > 0) {
                <button mat-stroked-button type="button" (click)="markAll('present')">
                  Усі присутні
                </button>
                <button mat-stroked-button type="button" (click)="markAll('absent')">
                  Усі відсутні
                </button>
              }
              @if (existingSession() && canEdit()) {
                <button
                  mat-button
                  type="button"
                  (click)="deleteCurrentSession()"
                  aria-label="Видалити запис тренування"
                >
                  <mat-icon aria-hidden="true">delete_outline</mat-icon>
                  Видалити
                </button>
              }
              @if (canEdit()) {
                <button
                  mat-flat-button
                  type="button"
                  [disabled]="draftRows().length === 0"
                  (click)="saveSession()"
                >
                  <mat-icon aria-hidden="true">save</mat-icon>
                  Зберегти присутність
                </button>
              }
            </div>
          </div>

          <div class="live-summary" aria-live="polite">
            <span class="status-badge status-present">Присутні: {{ liveSummary().present }}</span>
            <span class="status-badge status-late">Запізн.: {{ liveSummary().late }}</span>
            <span class="status-badge status-excused">Поважна: {{ liveSummary().excused }}</span>
            <span class="status-badge status-absent">Відсутні: {{ liveSummary().absent }}</span>
            <span class="points-pill">{{ liveSummary().attendanceRate }}%</span>
          </div>

          @if (draftRows().length === 0) {
            <div class="empty-state">
              <mat-icon aria-hidden="true">person_off</mat-icon>
              <span>У цій групі ще немає спортсменів. Додайте їх у редагуванні групи.</span>
            </div>
          } @else {
            <div class="table-wrapper">
              <table
                mat-table
                [dataSource]="draftRows()"
                class="data-table"
                aria-label="Відмітка присутності на тренуванні"
              >
                <ng-container matColumnDef="athlete">
                  <th mat-header-cell *matHeaderCellDef>Спортсмен</th>
                  <td mat-cell *matCellDef="let row">
                    <div class="cell-primary">
                      {{ row.fullName }}
                      @if (row.removedFromRoster) {
                        <span class="cell-secondary"> (поза складом)</span>
                      } @else if (!row.active) {
                        <span class="cell-secondary"> (неактивний)</span>
                      }
                    </div>
                    <app-belt-badge [rank]="row.beltRank" [compact]="true" />
                  </td>
                </ng-container>

                <ng-container matColumnDef="status">
                  <th mat-header-cell *matHeaderCellDef>Відмітка присутності</th>
                  <td mat-cell *matCellDef="let row">
                    <mat-button-toggle-group
                      class="status-toggle-group"
                      [value]="row.status"
                      [disabled]="!canEdit()"
                      [hideSingleSelectionIndicator]="true"
                      (change)="setRowStatus(row.athleteId, $event.value)"
                      [attr.aria-label]="'Присутність: ' + row.fullName"
                    >
                      @for (opt of statuses; track opt.value) {
                        <mat-button-toggle
                          [value]="opt.value"
                          [class]="'toggle-' + opt.value"
                        >
                          {{ opt.shortLabel }}
                        </mat-button-toggle>
                      }
                    </mat-button-toggle-group>
                  </td>
                </ng-container>

                <ng-container matColumnDef="note">
                  <th mat-header-cell *matHeaderCellDef>Примітка</th>
                  <td mat-cell *matCellDef="let row">
                    <mat-form-field
                      appearance="outline"
                      subscriptSizing="dynamic"
                      class="note-field"
                    >
                      <input
                        matInput
                        type="text"
                        [value]="row.note"
                        [disabled]="!canEdit()"
                        (input)="onRowNoteInput(row.athleteId, $event)"
                        placeholder="Причина / коментар"
                        [attr.aria-label]="'Примітка для ' + row.fullName"
                      />
                    </mat-form-field>
                  </td>
                </ng-container>

                <tr mat-header-row *matHeaderRowDef="displayedColumns"></tr>
                <tr mat-row *matRowDef="let row; columns: displayedColumns"></tr>
              </table>
            </div>
          }
        </section>

        <section class="surface-card">
          <div class="history-header">
            <h2 class="section-title">Історія занять групи ({{ groupHistory().length }})</h2>
          </div>
          @if (groupHistory().length === 0) {
            <div class="empty-state">
              <mat-icon aria-hidden="true">history</mat-icon>
              <span>Для цієї групи ще немає збережених тренувань.</span>
            </div>
          } @else {
            <div class="table-wrapper">
              <table
                mat-table
                [dataSource]="groupHistory()"
                class="data-table"
                aria-label="Історія занять групи"
              >
                <ng-container matColumnDef="date">
                  <th mat-header-cell *matHeaderCellDef>Дата</th>
                  <td mat-cell *matCellDef="let sess">
                    <div class="cell-primary">{{ sess.date | date: 'dd.MM.yyyy' }}</div>
                    <div class="cell-secondary">{{ sess.markedByName }}</div>
                  </td>
                </ng-container>

                <ng-container matColumnDef="topic">
                  <th mat-header-cell *matHeaderCellDef>Тема</th>
                  <td mat-cell *matCellDef="let sess">{{ sess.topic || '—' }}</td>
                </ng-container>

                <ng-container matColumnDef="breakdown">
                  <th mat-header-cell *matHeaderCellDef>Прис. / Запізн. / Поважн. / Відс.</th>
                  <td mat-cell *matCellDef="let sess">
                    {{ sessionSummary(sess).present }} / {{ sessionSummary(sess).late }} /
                    {{ sessionSummary(sess).excused }} / {{ sessionSummary(sess).absent }}
                  </td>
                </ng-container>

                <ng-container matColumnDef="rate">
                  <th mat-header-cell *matHeaderCellDef>Відвідуваність</th>
                  <td mat-cell *matCellDef="let sess">
                    <span class="points-pill">{{ sessionSummary(sess).attendanceRate }}%</span>
                  </td>
                </ng-container>

                <ng-container matColumnDef="open">
                  <th mat-header-cell *matHeaderCellDef>Дія</th>
                  <td mat-cell *matCellDef="let sess">
                    <button mat-button type="button" (click)="dateChange.emit(sess.date)">
                      {{ sess.date === selectedDate() ? 'Відкрито' : 'Відкрити' }}
                    </button>
                  </td>
                </ng-container>

                <tr mat-header-row *matHeaderRowDef="historyColumns"></tr>
                <tr mat-row *matRowDef="let row; columns: historyColumns"></tr>
              </table>
            </div>
          }
        </section>
      } @else {
        <div class="surface-card empty-state">
          <mat-icon aria-hidden="true">group_work</mat-icon>
          <span>Спочатку створіть або оберіть навчальну групу.</span>
        </div>
      }
    </div>
  `,
  styles: `
    .journal-stack {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .filter-field-wide {
      flex: 2 1 240px;
      max-width: 380px;
    }

    .sheet-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px 16px;
      padding: 14px 16px;
      border-bottom: 1px solid var(--crm-border);
    }

    .sheet-meta,
    .sheet-actions,
    .live-summary {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .live-summary {
      padding: 10px 16px;
      background: var(--crm-surface-alt);
      border-bottom: 1px solid var(--crm-border);
    }

    .badge-icon {
      font-size: 16px;
      width: 16px;
      height: 16px;
    }

    .note-field {
      width: 100%;
      min-width: 160px;
      padding: 4px 0;
    }

    .history-header {
      padding: 14px 16px;
      border-bottom: 1px solid var(--crm-border);
    }

    .section-title {
      margin: 0;
      font-size: 1rem;
      font-weight: 700;
      color: var(--crm-navy);
    }

    .toggle-present {
      --mat-button-toggle-selected-state-background-color: var(--crm-success-bg);
      --mat-button-toggle-selected-state-text-color: var(--crm-success-fg);
    }

    .toggle-late {
      --mat-button-toggle-selected-state-background-color: var(--crm-warn-bg);
      --mat-button-toggle-selected-state-text-color: var(--crm-warn-fg);
    }

    .toggle-excused {
      --mat-button-toggle-selected-state-background-color: var(--crm-info-bg);
      --mat-button-toggle-selected-state-text-color: var(--crm-info-fg);
    }

    .toggle-absent {
      --mat-button-toggle-selected-state-background-color: var(--crm-danger-bg);
      --mat-button-toggle-selected-state-text-color: var(--crm-danger-fg);
    }
  `,
})
export class AttendanceJournalComponent {
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly store = inject(CrmStoreService);
  protected readonly auth = inject(AuthService);

  readonly selectedGroupId = input<string>('');
  readonly selectedDate = input<string>(formatIsoDateLocal());
  readonly groupChange = output<string>();
  readonly dateChange = output<string>();

  protected readonly statuses = ALL_ATTENDANCE_STATUSES;
  protected readonly displayedColumns: readonly string[] = ['athlete', 'status', 'note'];
  protected readonly historyColumns: readonly string[] = ['date', 'topic', 'breakdown', 'rate', 'open'];

  protected readonly topic = signal('');
  protected readonly draftRows = signal<readonly DraftAttendanceRow[]>([]);
  protected readonly hasUnsavedChanges = signal(false);

  protected readonly effectiveGroupId = computed(() => {
    const requested = this.selectedGroupId();
    if (requested && this.store.trainingGroups().some((g) => g.id === requested)) {
      return requested;
    }
    return this.store.trainingGroups()[0]?.id ?? '';
  });

  protected readonly selectedGroup = computed(() =>
    this.store.trainingGroups().find((group) => group.id === this.effectiveGroupId()) ?? null,
  );

  protected readonly canEdit = computed(() => {
    const group = this.selectedGroup();
    return Boolean(group && this.auth.canMarkAttendanceForGroup(group));
  });

  protected readonly existingSession = computed(() => {
    const groupId = this.effectiveGroupId();
    const date = this.selectedDate();
    if (!groupId || !date) {
      return null;
    }
    return (
      this.store
        .attendanceSessions()
        .find((session) => session.groupId === groupId && session.date === date) ?? null
    );
  });

  protected readonly groupHistory = computed(() => {
    const groupId = this.effectiveGroupId();
    if (!groupId) {
      return [];
    }
    return this.store
      .attendanceSessions()
      .filter((session) => session.groupId === groupId)
      .sort((a, b) => b.date.localeCompare(a.date));
  });

  protected readonly liveSummary = computed(() =>
    summarizeAttendanceRecords(
      this.draftRows().map((row) => ({
        athleteId: row.athleteId,
        status: row.status,
        note: row.note,
      })),
    ),
  );

  constructor() {
    effect(() => {
      const group = this.selectedGroup();
      const session = this.existingSession();
      const athletesMap = new Map(this.store.athletes().map((ath) => [ath.id, ath]));

      if (!group) {
        this.topic.set('');
        this.draftRows.set([]);
        this.hasUnsavedChanges.set(false);
        return;
      }

      const recordMap = new Map((session?.records ?? []).map((rec) => [rec.athleteId, rec]));
      const rosterSet = new Set(group.athleteIds);
      const rows: DraftAttendanceRow[] = [];

      for (const athleteId of group.athleteIds) {
        const athlete = athletesMap.get(athleteId);
        if (!athlete) {
          continue;
        }
        const saved = recordMap.get(athleteId);
        rows.push({
          athleteId: athlete.id,
          fullName: athlete.fullName,
          beltRank: athlete.beltRank,
          active: athlete.active,
          removedFromRoster: false,
          status: saved?.status ?? 'present',
          note: saved?.note ?? '',
        });
      }

      if (session) {
        for (const rec of session.records) {
          if (rosterSet.has(rec.athleteId)) {
            continue;
          }
          const athlete = athletesMap.get(rec.athleteId);
          if (!athlete) {
            continue;
          }
          rows.push({
            athleteId: athlete.id,
            fullName: athlete.fullName,
            beltRank: athlete.beltRank,
            active: athlete.active,
            removedFromRoster: true,
            status: rec.status,
            note: rec.note,
          });
        }
      }

      rows.sort((a, b) => a.fullName.localeCompare(b.fullName, 'uk'));
      this.topic.set(session?.topic ?? '');
      this.draftRows.set(rows);
      this.hasUnsavedChanges.set(false);
    });
  }

  protected isAssigned(group: TrainingGroup): boolean {
    return this.auth.isAssignedToGroup(group);
  }

  protected sessionSummary(session: AttendanceSession): AttendanceSummaryCounts {
    return summarizeAttendanceRecords(session.records);
  }

  protected onDateInput(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.value) {
      this.dateChange.emit(target.value);
    }
  }

  protected onTopicInput(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement) {
      this.topic.set(target.value);
      this.hasUnsavedChanges.set(true);
    }
  }

  protected setRowStatus(athleteId: string, status: AttendanceStatus): void {
    if (!this.canEdit()) {
      return;
    }
    this.draftRows.update((rows) =>
      rows.map((row) => (row.athleteId === athleteId ? { ...row, status } : row)),
    );
    this.hasUnsavedChanges.set(true);
  }

  protected onRowNoteInput(athleteId: string, event: Event): void {
    if (!this.canEdit()) {
      return;
    }
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) {
      return;
    }
    const note = target.value;
    this.draftRows.update((rows) =>
      rows.map((row) => (row.athleteId === athleteId ? { ...row, note } : row)),
    );
    this.hasUnsavedChanges.set(true);
  }

  protected markAll(status: AttendanceStatus): void {
    if (!this.canEdit()) {
      return;
    }
    this.draftRows.update((rows) => rows.map((row) => ({ ...row, status })));
    this.hasUnsavedChanges.set(true);
  }

  protected saveSession(): void {
    const group = this.selectedGroup();
    if (!group) {
      return;
    }
    const res = this.store.saveAttendanceSession({
      groupId: group.id,
      date: this.selectedDate(),
      topic: this.topic(),
      records: this.draftRows().map((row) => ({
        athleteId: row.athleteId,
        status: row.status,
        note: row.note,
      })),
    });
    if (res.ok) {
      this.hasUnsavedChanges.set(false);
    }
    this.snackBar.open(
      res.ok ? 'Присутність успішно збережено.' : (res.error ?? 'Помилка збереження.'),
      'OK',
      { duration: 3000 },
    );
  }

  protected deleteCurrentSession(): void {
    const session = this.existingSession();
    if (!session) {
      return;
    }
    const ref = this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(
      ConfirmDialogComponent,
      {
        data: {
          title: 'Видалити запис тренування?',
          message: `Видалити журнал присутності за ${session.date}${session.topic ? ` («${session.topic}»)` : ''}?`,
          confirmLabel: 'Видалити',
          destructive: true,
        },
      },
    );
    ref.afterClosed().subscribe((confirmed) => {
      if (!confirmed) {
        return;
      }
      const res = this.store.deleteAttendanceSession(session.id);
      this.snackBar.open(
        res.ok ? 'Запис тренування видалено.' : (res.error ?? 'Помилка видалення.'),
        'OK',
        { duration: 3000 },
      );
    });
  }
}
