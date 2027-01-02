import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';

import { AttendanceSession, TrainingGroup } from '../../core/models/crm.models';
import { AuthService } from '../../core/services/auth.service';
import { CrmStoreService } from '../../core/services/crm-store.service';
import {
  DEFAULT_MONTHLY_TRAINING_SLOTS,
  formatIsoMonthLocal,
  formatMonthLabelUk,
  isRecordAttended,
  resolveAthleteMonthlyAmount,
  shiftIsoMonth,
} from '../../core/utils/attendance.util';

interface MatrixAthleteRow {
  readonly index: number;
  readonly athleteId: string;
  readonly fullName: string;
  readonly active: boolean;
  readonly removedFromRoster: boolean;
  readonly attendedCount: number;
  readonly resolvedAmount: number;
  readonly hasManualAmount: boolean;
}

@Component({
  selector: 'app-attendance-journal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatTooltipModule,
  ],
  template: `
    <div class="journal-stack">
      <div class="filter-bar">
        <mat-form-field appearance="outline" class="filter-field-wide">
          <mat-label>Навчальна група</mat-label>
          <mat-select
            [value]="effectiveGroupId()"
            (selectionChange)="onGroupSelect($event.value)"
            aria-label="Оберіть навчальну групу"
          >
            @for (group of visibleGroups(); track group.id) {
              <mat-option [value]="group.id">
                {{ group.name }}{{ group.active ? '' : ' (архів)'
                }}{{ isAssigned(group) ? ' — моя' : '' }}
              </mat-option>
            }
          </mat-select>
        </mat-form-field>

        <div class="month-nav" role="group" aria-label="Навігація по місяцях">
          <button
            mat-icon-button
            type="button"
            (click)="shiftMonth(-1)"
            aria-label="Попередній місяць"
          >
            <mat-icon aria-hidden="true">chevron_left</mat-icon>
          </button>

          <mat-form-field appearance="outline" class="month-field">
            <mat-label>Місяць</mat-label>
            <input
              matInput
              type="month"
              [value]="selectedMonth()"
              (change)="onMonthInput($event)"
              aria-label="Місяць табеля відвідуваності"
            />
          </mat-form-field>

          <button
            mat-icon-button
            type="button"
            (click)="shiftMonth(1)"
            aria-label="Наступний місяць"
          >
            <mat-icon aria-hidden="true">chevron_right</mat-icon>
          </button>
        </div>

        @if (selectedGroup(); as group) {
          <span class="tariff-chip">
            Тариф: <strong>{{ group.sessionPrice }} грн / трен.</strong>
          </span>
        }

        <span class="toolbar-spacer"></span>

        @if (canEdit()) {
          <button mat-stroked-button type="button" (click)="addSlotColumn()">
            <mat-icon aria-hidden="true">add</mat-icon>
            Тренування
          </button>
        }
      </div>

      @if (selectedGroup(); as group) {
        @if (!canEdit()) {
          <div class="role-notice role-notice-warn" role="status">
            <mat-icon aria-hidden="true">lock</mat-icon>
            <span class="notice-text">
              @if (!group.active) {
                Група знаходиться в архіві — табель доступний лише для перегляду.
              } @else if (isBlockedByMonthRestriction()) {
                Проставляти присутність дозволено лише за поточний місяць ({{ currentMonthLabel }}).
                Інші місяці доступні лише для перегляду.
              } @else if (!auth.activePermissions().groups.markAttendance && !auth.isHeadAdmin()) {
                Ваша модель керування дозволяє лише перегляд журналу присутності.
              } @else {
                Ви не закріплені за цією групою. Відмічати присутність можуть лише закріплені
                тренери або Головний адмін.
              }
            </span>
            @if (isBlockedByMonthRestriction()) {
              <button mat-stroked-button type="button" (click)="goToCurrentMonth()">
                Повернутись до поточного місяця
              </button>
            }
          </div>
        }

        <section class="surface-card">
          <div class="sheet-toolbar">
            <div class="sheet-meta">
              <span class="month-title">{{ monthLabel() }}</span>
              <span class="status-badge status-info">
                Проведено тренувань: {{ conductedSessionsCount() }}
              </span>
              <span class="status-badge status-present">
                Усього відвідувань: {{ totalAttendanceCount() }}
              </span>
              <span class="points-pill">{{ totalAmount() }} грн</span>
            </div>
            @if (canEdit()) {
              <span class="cell-secondary">
                Зміни зберігаються автоматично. Клік на номер тренування відмічає або знімає всю
                групу.
              </span>
            }
          </div>

          @if (matrixRows().length === 0) {
            <div class="empty-state">
              <mat-icon aria-hidden="true">person_off</mat-icon>
              <span>У цій групі ще немає спортсменів. Додайте їх у редагуванні групи.</span>
            </div>
          } @else {
            <div class="matrix-wrapper">
              <table
                class="attendance-matrix"
                [attr.aria-label]="'Табель присутності: ' + group.name"
              >
                <thead>
                  <tr>
                    <th class="col-num sticky-col-1" scope="col">№</th>
                    <th class="col-name sticky-col-2" scope="col">ПІБ</th>
                    @for (slot of slotNumbers(); track slot) {
                      <th
                        class="col-slot"
                        [class.col-slot-active]="isSlotConducted(slot)"
                        scope="col"
                      >
                        @if (canEdit()) {
                          <button
                            class="slot-header-btn"
                            type="button"
                            (click)="onToggleColumn(slot)"
                            [matTooltip]="slotTooltip(slot)"
                            [attr.aria-label]="slot + ' — відмітити або зняти всіх на тренуванні'"
                          >
                            {{ slot }}
                          </button>
                        } @else {
                          <span>{{ slot }}</span>
                        }
                      </th>
                    }
                    <th class="col-count" scope="col">К-ть трен</th>
                    <th class="col-sum" scope="col">Сума</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of matrixRows(); track row.athleteId) {
                    <tr [class.row-alt]="row.index % 2 === 0">
                      <td class="col-num sticky-col-1">{{ row.index }}</td>
                      <td class="col-name sticky-col-2">
                        <span class="athlete-name">{{ row.fullName }}</span>
                        @if (row.removedFromRoster) {
                          <span class="cell-secondary"> (поза складом)</span>
                        } @else if (!row.active) {
                          <span class="cell-secondary"> (неакт.)</span>
                        }
                      </td>
                      @for (slot of slotNumbers(); track slot) {
                        <td class="col-slot" [class.col-slot-active]="isSlotConducted(slot)">
                          <mat-checkbox
                            class="matrix-checkbox"
                            [checked]="isPresent(row.athleteId, slot)"
                            [disabled]="!canEdit()"
                            (change)="onToggleCell(row.athleteId, slot, $event.checked)"
                            [aria-label]="row.fullName + ' — тренування №' + slot"
                          />
                        </td>
                      }
                      <td class="col-count">{{ row.attendedCount }}</td>
                      <td class="col-sum">
                        <input
                          class="sum-input"
                          [class.sum-manual]="row.hasManualAmount"
                          type="number"
                          min="0"
                          step="10"
                          [value]="row.resolvedAmount"
                          [disabled]="!canEditAmounts()"
                          (change)="onAmountChange(row.athleteId, $event)"
                          [title]="
                            row.hasManualAmount
                              ? 'Ручна сума (очистіть поле для авторозрахунку)'
                              : 'Розраховано автоматично за тарифом'
                          "
                          [attr.aria-label]="'Сума для ' + row.fullName + ' (грн)'"
                        />
                      </td>
                    </tr>
                  }
                </tbody>
                <tfoot>
                  <tr class="totals-row">
                    <td class="col-num sticky-col-1"></td>
                    <td class="col-name sticky-col-2">Разом</td>
                    @for (slot of slotNumbers(); track slot) {
                      <td class="col-slot">{{ slotCount(slot) || '' }}</td>
                    }
                    <td class="col-count">{{ totalAttendanceCount() }}</td>
                    <td class="col-sum totals-sum">{{ totalAmount() }}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          }
        </section>
      } @else {
        <div class="surface-card empty-state">
          <mat-icon aria-hidden="true">group_work</mat-icon>
          <span>Немає доступних навчальних груп для відображення.</span>
        </div>
      }
    </div>
  `,
  styles: `
    .journal-stack {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .filter-field-wide {
      flex: 2 1 240px;
      max-width: 360px;
    }

    .month-nav {
      display: flex;
      align-items: center;
      gap: 2px;
      margin-bottom: 14px;
    }

    .month-field {
      width: 170px;
      margin-bottom: -14px;
    }

    .tariff-chip {
      padding: 6px 12px;
      border-radius: 999px;
      background: var(--crm-surface-alt);
      border: 1px solid var(--crm-border);
      font-size: 0.84rem;
      margin-bottom: 14px;
    }

    .toolbar-spacer {
      flex: 1 1 auto;
    }

    .notice-text {
      flex: 1 1 auto;
    }

    .sheet-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px 16px;
      padding: 12px 16px;
      border-bottom: 1px solid var(--crm-border);
    }

    .sheet-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .month-title {
      font-size: 1rem;
      font-weight: 700;
      color: var(--crm-navy);
      margin-right: 4px;
    }

    .matrix-wrapper {
      width: 100%;
      overflow-x: auto;
    }

    .attendance-matrix {
      width: 100%;
      border-collapse: separate;
      border-spacing: 0;
      font-size: 0.875rem;
    }

    .attendance-matrix th,
    .attendance-matrix td {
      border-right: 1px solid var(--crm-border);
      border-bottom: 1px solid var(--crm-border);
      padding: 4px 6px;
      background: var(--crm-surface);
      vertical-align: middle;
    }

    .attendance-matrix thead th {
      background: var(--crm-surface-alt);
      color: var(--crm-navy);
      font-weight: 700;
      padding: 8px 6px;
      white-space: nowrap;
    }

    .row-alt td {
      background: #f8fafd;
    }

    .col-num {
      width: 40px;
      min-width: 40px;
      text-align: center;
      color: var(--crm-text-muted);
      font-variant-numeric: tabular-nums;
    }

    .col-name {
      min-width: 210px;
      max-width: 260px;
      text-align: left;
      padding-left: 10px;
      padding-right: 10px;
      white-space: nowrap;
    }

    .athlete-name {
      font-weight: 600;
      color: var(--crm-text);
    }

    .sticky-col-1 {
      position: sticky;
      left: 0;
      z-index: 2;
    }

    .sticky-col-2 {
      position: sticky;
      left: 40px;
      z-index: 2;
      box-shadow: 2px 0 0 var(--crm-border);
    }

    thead .sticky-col-1,
    thead .sticky-col-2 {
      z-index: 3;
    }

    .col-slot {
      width: 38px;
      min-width: 38px;
      text-align: center;
      padding: 2px 0;
    }

    .col-slot-active {
      background: #eef5ff !important;
    }

    .slot-header-btn {
      width: 100%;
      border: none;
      background: transparent;
      color: inherit;
      font: inherit;
      font-weight: 700;
      padding: 4px 2px;
      border-radius: 6px;
      cursor: pointer;
    }

    .slot-header-btn:hover,
    .slot-header-btn:focus-visible {
      background: #dce8fb;
      outline: 2px solid var(--crm-navy-soft);
      outline-offset: -2px;
    }

    .matrix-checkbox {
      display: inline-flex;
      transform: scale(0.92);
    }

    .col-count {
      width: 84px;
      min-width: 84px;
      text-align: center;
      font-weight: 700;
      color: var(--crm-navy);
      font-variant-numeric: tabular-nums;
      border-left: 2px solid var(--crm-border);
    }

    .col-sum {
      width: 96px;
      min-width: 96px;
      text-align: right;
      padding: 4px 8px;
      font-variant-numeric: tabular-nums;
    }

    .sum-input {
      width: 78px;
      padding: 4px 6px;
      border: 1px solid var(--crm-border);
      border-radius: 6px;
      text-align: right;
      font: inherit;
      font-weight: 600;
      color: var(--crm-text);
      background: var(--crm-surface);
      font-variant-numeric: tabular-nums;
    }

    .sum-input:disabled {
      background: transparent;
      border-color: transparent;
      color: var(--crm-text);
    }

    .sum-manual {
      border-color: var(--crm-info-fg);
      background: var(--crm-info-bg);
    }

    .totals-row td {
      background: var(--crm-surface-alt) !important;
      font-weight: 700;
      color: var(--crm-navy);
      border-top: 2px solid var(--crm-border);
      padding-top: 8px;
      padding-bottom: 8px;
    }

    .totals-sum {
      text-align: right;
      padding-right: 14px;
    }
  `,
})
export class AttendanceJournalComponent {
  private readonly snackBar = inject(MatSnackBar);

  protected readonly store = inject(CrmStoreService);
  protected readonly auth = inject(AuthService);

  readonly selectedGroupId = input<string>('');
  readonly selectedMonth = input<string>(formatIsoMonthLocal());
  readonly groupChange = output<string>();
  readonly monthChange = output<string>();

  private readonly extraSlots = signal(0);
  protected readonly currentMonth = formatIsoMonthLocal();
  protected readonly currentMonthLabel = formatMonthLabelUk(this.currentMonth);

  protected readonly visibleGroups = computed(() =>
    this.store.trainingGroups().filter((group) => this.auth.canViewGroup(group)),
  );

  protected readonly effectiveGroupId = computed(() => {
    const requested = this.selectedGroupId();
    const groups = this.visibleGroups();
    if (requested && groups.some((g) => g.id === requested)) {
      return requested;
    }
    return groups[0]?.id ?? '';
  });

  protected readonly selectedGroup = computed(
    () => this.visibleGroups().find((group) => group.id === this.effectiveGroupId()) ?? null,
  );

  protected readonly isBlockedByMonthRestriction = computed(
    () =>
      this.auth.isAttendanceRestrictedToCurrentMonth() &&
      this.selectedMonth() !== this.currentMonth &&
      (this.auth.isHeadAdmin() || this.auth.activePermissions().groups.markAttendance),
  );

  protected readonly canEdit = computed(() => {
    const group = this.selectedGroup();
    return Boolean(group && this.auth.canMarkAttendanceForGroup(group, this.selectedMonth()));
  });

  protected readonly canEditAmounts = computed(() => {
    const group = this.selectedGroup();
    return Boolean(group && this.auth.canEditAttendanceAmounts(group, this.selectedMonth()));
  });

  protected readonly monthLabel = computed(() => formatMonthLabelUk(this.selectedMonth()));

  private readonly visibleAthleteIdsSet = computed(() => {
    const set = new Set<string>();
    for (const athlete of this.store.athletes()) {
      if (this.auth.canViewAthleteInGroup(athlete)) {
        set.add(athlete.id);
      }
    }
    return set;
  });

  private readonly monthSessions = computed(() => {
    const groupId = this.effectiveGroupId();
    const month = this.selectedMonth();
    if (!groupId || !month) {
      return [];
    }
    const allowedAthletes = this.visibleAthleteIdsSet();
    return this.store
      .attendanceSessions()
      .filter((session) => session.groupId === groupId && session.month === month)
      .map((session) => ({
        ...session,
        records: session.records.filter((rec) => allowedAthletes.has(rec.athleteId)),
      }));
  });

  private readonly sessionBySlot = computed(() => {
    const map = new Map<number, AttendanceSession>();
    for (const session of this.monthSessions()) {
      map.set(session.slotNumber, session);
    }
    return map;
  });

  private readonly presentKeys = computed(() => {
    const set = new Set<string>();
    for (const session of this.monthSessions()) {
      for (const rec of session.records) {
        if (isRecordAttended(rec)) {
          set.add(`${rec.athleteId}|${session.slotNumber}`);
        }
      }
    }
    return set;
  });

  private readonly manualAmountMap = computed(() => {
    const groupId = this.effectiveGroupId();
    const month = this.selectedMonth();
    const map = new Map<string, number>();
    for (const item of this.store.monthlyAmounts()) {
      if (item.groupId === groupId && item.month === month) {
        map.set(item.athleteId, item.amount);
      }
    }
    return map;
  });

  protected readonly slotNumbers = computed(() => {
    const maxUsed = this.monthSessions().reduce(
      (max, session) => Math.max(max, session.slotNumber),
      0,
    );
    const total = Math.max(DEFAULT_MONTHLY_TRAINING_SLOTS, maxUsed) + this.extraSlots();
    return Array.from({ length: total }, (_, idx) => idx + 1);
  });

  protected readonly matrixRows = computed((): readonly MatrixAthleteRow[] => {
    const group = this.selectedGroup();
    if (!group) {
      return [];
    }
    const athletesMap = new Map(this.store.athletes().map((ath) => [ath.id, ath]));
    const rosterSet = new Set(group.athleteIds);
    const athleteIds = new Set<string>(group.athleteIds);

    for (const session of this.monthSessions()) {
      for (const rec of session.records) {
        if (isRecordAttended(rec)) {
          athleteIds.add(rec.athleteId);
        }
      }
    }

    const presentSet = this.presentKeys();
    const slots = this.slotNumbers();
    const manualMap = this.manualAmountMap();

    const list = Array.from(athleteIds)
      .map((athleteId) => athletesMap.get(athleteId))
      .filter(
        (ath): ath is NonNullable<typeof ath> =>
          ath !== undefined && this.auth.canViewAthleteInGroup(ath),
      )
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'uk'));

    return list.map((athlete, idx) => {
      let attendedCount = 0;
      for (const slot of slots) {
        if (presentSet.has(`${athlete.id}|${slot}`)) {
          attendedCount += 1;
        }
      }
      const hasManualAmount = manualMap.has(athlete.id);
      const manual = hasManualAmount ? (manualMap.get(athlete.id) ?? null) : null;
      return {
        index: idx + 1,
        athleteId: athlete.id,
        fullName: athlete.fullName,
        active: athlete.active,
        removedFromRoster: !rosterSet.has(athlete.id),
        attendedCount,
        resolvedAmount: resolveAthleteMonthlyAmount(attendedCount, group.sessionPrice, manual),
        hasManualAmount,
      };
    });
  });

  protected readonly conductedSessionsCount = computed(
    () => this.monthSessions().filter((session) => session.records.some(isRecordAttended)).length,
  );

  protected readonly totalAttendanceCount = computed(() =>
    this.matrixRows().reduce((sum, row) => sum + row.attendedCount, 0),
  );

  protected readonly totalAmount = computed(() =>
    this.matrixRows().reduce((sum, row) => sum + row.resolvedAmount, 0),
  );

  protected isAssigned(group: TrainingGroup): boolean {
    return this.auth.isAssignedToGroup(group);
  }

  protected isPresent(athleteId: string, slot: number): boolean {
    return this.presentKeys().has(`${athleteId}|${slot}`);
  }

  protected isSlotConducted(slot: number): boolean {
    const session = this.sessionBySlot().get(slot);
    return Boolean(session && session.records.some(isRecordAttended));
  }

  protected slotCount(slot: number): number {
    const session = this.sessionBySlot().get(slot);
    if (!session) {
      return 0;
    }
    return session.records.filter(isRecordAttended).length;
  }

  protected slotTooltip(slot: number): string {
    const session = this.sessionBySlot().get(slot);
    const dateSuffix = session?.date ? ` (${session.date})` : '';
    return `Тренування №${slot}${dateSuffix} — натисніть, щоб відмітити або зняти всіх`;
  }

  protected onGroupSelect(groupId: string): void {
    this.extraSlots.set(0);
    this.groupChange.emit(groupId);
  }

  protected shiftMonth(delta: number): void {
    this.extraSlots.set(0);
    this.monthChange.emit(shiftIsoMonth(this.selectedMonth(), delta));
  }

  protected onMonthInput(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement && /^\d{4}-\d{2}$/.test(target.value)) {
      this.extraSlots.set(0);
      this.monthChange.emit(target.value);
    }
  }

  protected goToCurrentMonth(): void {
    this.extraSlots.set(0);
    this.monthChange.emit(this.currentMonth);
  }

  protected addSlotColumn(): void {
    this.extraSlots.update((n) => n + 1);
  }

  protected onToggleCell(athleteId: string, slot: number, checked: boolean): void {
    const group = this.selectedGroup();
    if (!group) {
      return;
    }
    void this.handleToggleCell(group.id, athleteId, slot, checked);
  }

  protected onToggleColumn(slot: number): void {
    const group = this.selectedGroup();
    if (!group) {
      return;
    }
    const visibleIds = this.matrixRows().map((row) => row.athleteId);
    const allChecked =
      visibleIds.length > 0 && visibleIds.every((athleteId) => this.isPresent(athleteId, slot));
    void this.handleToggleColumn(group.id, slot, !allChecked);
  }

  protected onAmountChange(athleteId: string, event: Event): void {
    const group = this.selectedGroup();
    const target = event.target;
    if (!group || !(target instanceof HTMLInputElement)) {
      return;
    }
    const raw = target.value.trim();
    const amount = raw === '' ? null : Number(raw);
    void this.handleAmountChange(group.id, athleteId, amount);
  }

  private async handleToggleCell(
    groupId: string,
    athleteId: string,
    slot: number,
    checked: boolean,
  ): Promise<void> {
    const res = await this.store.toggleAttendanceCell(
      groupId,
      this.selectedMonth(),
      slot,
      athleteId,
      checked,
    );
    if (!res.ok) {
      this.snackBar.open(res.error ?? 'Помилка збереження.', 'OK', { duration: 3000 });
    }
  }

  private async handleToggleColumn(
    groupId: string,
    slot: number,
    selectAll: boolean,
  ): Promise<void> {
    const res = await this.store.toggleAttendanceColumn(
      groupId,
      this.selectedMonth(),
      slot,
      selectAll,
    );
    if (!res.ok) {
      this.snackBar.open(res.error ?? 'Помилка збереження.', 'OK', { duration: 3000 });
    }
  }

  private async handleAmountChange(
    groupId: string,
    athleteId: string,
    amount: number | null,
  ): Promise<void> {
    const res = await this.store.setMonthlyAthleteAmount(
      groupId,
      this.selectedMonth(),
      athleteId,
      amount,
    );
    if (!res.ok) {
      this.snackBar.open(res.error ?? 'Помилка збереження суми.', 'OK', { duration: 3000 });
    }
  }
}
