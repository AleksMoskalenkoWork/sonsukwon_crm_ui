import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { RouterLink } from '@angular/router';

import { Competition, CompetitionResult } from '../../core/models/crm.models';
import { AuthService } from '../../core/services/auth.service';
import {
  CompetitionPayload,
  CrmStoreService,
  ResultPayload,
} from '../../core/services/crm-store.service';
import {
  ALL_SEASONS,
  calculateCompetitionPoints,
  formatPoints,
  getCompetitionLevelLabel,
  getCompetitionStatusLabel,
  getDisciplineLabel,
  getPlacementLabel,
} from '../../core/utils/scoring.util';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { CompetitionDialogComponent, CompetitionDialogData } from './competition-dialog.component';
import { ResultDialogComponent, ResultDialogData } from './result-dialog.component';

@Component({
  selector: 'app-competitions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    MatExpansionModule,
    MatTableModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatSelectModule,
    PageHeaderComponent,
  ],
  template: `
    <div class="page-container">
      <app-page-header
        title="Календар змагань"
        subtitle="Планові та завершені турніри, результати виступів та автоматичний розрахунок балів"
      >
        @if (auth.canAccessModule('applications')) {
          <a mat-stroked-button routerLink="/applications">
            <mat-icon aria-hidden="true">assignment</mat-icon>
            Заявки
          </a>
        }
        @if (auth.canManageCompetitions()) {
          <button mat-flat-button type="button" (click)="openCreateCompetition()">
            <mat-icon aria-hidden="true">add</mat-icon>
            Додати змагання
          </button>
        }
      </app-page-header>

      <form class="filter-bar" [formGroup]="filtersForm" aria-label="Фільтри змагань">
        <mat-form-field appearance="outline" class="filter-field">
          <mat-label>Сезон</mat-label>
          <mat-select formControlName="season">
            <mat-option [value]="allSeasons">Усі сезони</mat-option>
            @for (season of store.seasons(); track season) {
              <mat-option [value]="season">{{ season }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline" class="filter-field">
          <mat-label>Статус турніру</mat-label>
          <mat-select formControlName="status">
            <mat-option value="all">Усі статуси</mat-option>
            <mat-option value="registration_open">Відкрита реєстрація</mat-option>
            <mat-option value="upcoming">Заплановано</mat-option>
            <mat-option value="completed">Завершено</mat-option>
          </mat-select>
        </mat-form-field>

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
      </form>

      @if (filteredCompetitions().length === 0) {
        <div class="surface-card empty-state">
          <mat-icon aria-hidden="true">event_busy</mat-icon>
          <span>
            {{
              store.competitions().length === 0
                ? 'Змагань ще не додано.'
                : 'Змагання за обраними фільтрами відсутні.'
            }}
          </span>
          @if (store.competitions().length === 0 && auth.canManageCompetitions()) {
            <button mat-flat-button type="button" (click)="openCreateCompetition()">
              <mat-icon aria-hidden="true">add</mat-icon>
              Додати змагання
            </button>
          } @else if (hasActiveFilters()) {
            <button mat-stroked-button type="button" (click)="resetFilters()">
              <mat-icon aria-hidden="true">filter_alt_off</mat-icon>
              Скинути фільтри
            </button>
          }
        </div>
      } @else {
        <mat-accordion multi class="comp-accordion">
          @for (comp of filteredCompetitions(); track comp.id) {
            <mat-expansion-panel [expanded]="comp.status !== 'completed'">
              <mat-expansion-panel-header>
                <mat-panel-title class="comp-title-cell">
                  <span class="comp-name">{{ comp.name }}</span>
                  <span class="cell-secondary">
                    {{ comp.startDate | date: 'dd.MM.yyyy' }}
                    @if (comp.endDate !== comp.startDate) {
                      – {{ comp.endDate | date: 'dd.MM.yyyy' }}
                    }
                    · {{ comp.location }}
                  </span>
                </mat-panel-title>
                <mat-panel-description class="comp-desc-cell">
                  <span class="level-tag">{{ levelLabel(comp.level) }}</span>
                  <span class="status-badge" [class]="'status-badge status-' + comp.status">
                    {{ statusLabel(comp.status) }}
                  </span>
                </mat-panel-description>
              </mat-expansion-panel-header>

              <div class="comp-body">
                <p class="comp-text">{{ comp.description }}</p>

                <div class="comp-meta-row">
                  <span><strong>Сезон:</strong> {{ comp.season }}</span>
                  <span
                    ><strong>Дедлайн заявок:</strong>
                    {{ comp.registrationDeadline | date: 'dd.MM.yyyy' }}</span
                  >
                  <span
                    ><strong>Результатів внесено:</strong> {{ resultsFor(comp.id).length }}</span
                  >
                </div>

                <div class="comp-actions">
                  @if (comp.status !== 'completed' && auth.canAccessModule('applications')) {
                    <a
                      mat-stroked-button
                      routerLink="/applications"
                      [queryParams]="{ competitionId: comp.id }"
                    >
                      <mat-icon aria-hidden="true">how_to_reg</mat-icon>
                      Подати заявку
                    </a>
                  }
                  @if (auth.canManageCompetitions()) {
                    <button mat-stroked-button type="button" (click)="openEditCompetition(comp)">
                      <mat-icon aria-hidden="true">edit</mat-icon>
                      Редагувати турнір
                    </button>
                  }
                  @if (auth.canManageCompetitionResults()) {
                    <button mat-flat-button type="button" (click)="openAddResult(comp.id)">
                      <mat-icon aria-hidden="true">add_chart</mat-icon>
                      Додати результат
                    </button>
                  }
                </div>

                @if (resultsFor(comp.id).length > 0) {
                  <div class="table-wrapper results-table-box">
                    <table
                      mat-table
                      [dataSource]="resultsFor(comp.id)"
                      class="data-table"
                      [attr.aria-label]="'Результати турніру ' + comp.name"
                    >
                      <ng-container matColumnDef="athlete">
                        <th mat-header-cell *matHeaderCellDef>Спортсмен</th>
                        <td mat-cell *matCellDef="let res">{{ athleteName(res.athleteId) }}</td>
                      </ng-container>

                      <ng-container matColumnDef="discipline">
                        <th mat-header-cell *matHeaderCellDef>Дисципліна</th>
                        <td mat-cell *matCellDef="let res">
                          <div>{{ disciplineLabel(res.discipline) }}</div>
                          <div class="cell-secondary">{{ res.categoryLabel }}</div>
                        </td>
                      </ng-container>

                      <ng-container matColumnDef="placement">
                        <th mat-header-cell *matHeaderCellDef>Місце</th>
                        <td mat-cell *matCellDef="let res">
                          {{ placementLabel(res.placement, res.categoryAthletesCount) }}
                        </td>
                      </ng-container>

                      <ng-container matColumnDef="categoryCount">
                        <th mat-header-cell *matHeaderCellDef>Учасників у кат.</th>
                        <td mat-cell *matCellDef="let res">{{ res.categoryAthletesCount }}</td>
                      </ng-container>

                      <ng-container matColumnDef="points">
                        <th mat-header-cell *matHeaderCellDef>Бали</th>
                        <td mat-cell *matCellDef="let res">
                          <span class="points-pill">{{ resultPoints(res) }} б.</span>
                        </td>
                      </ng-container>

                      <ng-container matColumnDef="actions">
                        <th mat-header-cell *matHeaderCellDef>
                          <span class="cdk-visually-hidden">Дії</span>
                        </th>
                        <td mat-cell *matCellDef="let res">
                          @if (auth.canManageCompetitionResults()) {
                            <div class="actions-cell">
                              <button
                                mat-icon-button
                                type="button"
                                (click)="openEditResult(comp.id, res)"
                                [attr.aria-label]="
                                  'Редагувати результат: ' + athleteName(res.athleteId)
                                "
                              >
                                <mat-icon aria-hidden="true">edit</mat-icon>
                              </button>
                              <button
                                mat-icon-button
                                type="button"
                                (click)="deleteResult(res)"
                                [attr.aria-label]="
                                  'Видалити результат: ' + athleteName(res.athleteId)
                                "
                              >
                                <mat-icon aria-hidden="true">delete_outline</mat-icon>
                              </button>
                            </div>
                          }
                        </td>
                      </ng-container>

                      <tr mat-header-row *matHeaderRowDef="resultColumns"></tr>
                      <tr mat-row *matRowDef="let row; columns: resultColumns"></tr>
                    </table>
                  </div>
                }
              </div>
            </mat-expansion-panel>
          }
        </mat-accordion>
      }
    </div>
  `,
  styles: `
    .comp-accordion {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .comp-title-cell {
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
      padding: 6px 0;
    }

    .comp-name {
      font-weight: 700;
      color: var(--crm-navy);
    }

    .comp-desc-cell {
      justify-content: flex-end;
      gap: 8px;
      align-items: center;
    }

    .level-tag {
      font-size: 0.78rem;
      font-weight: 600;
      padding: 2px 8px;
      border-radius: 6px;
      background: var(--crm-surface-alt);
      color: var(--crm-text-muted);
    }

    .comp-body {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .comp-text {
      margin: 0;
      font-size: 0.9rem;
      color: var(--crm-text);
    }

    .comp-meta-row {
      display: flex;
      flex-wrap: wrap;
      gap: 18px;
      font-size: 0.85rem;
      color: var(--crm-text-muted);
    }

    .comp-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .results-table-box {
      border: 1px solid var(--crm-border);
      border-radius: 10px;
    }
  `,
})
export class CompetitionsComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly store = inject(CrmStoreService);
  protected readonly auth = inject(AuthService);
  protected readonly allSeasons = ALL_SEASONS;

  protected readonly filtersForm = this.fb.group({
    season: [ALL_SEASONS],
    status: ['all'],
  });

  private readonly filters = toSignal(this.filtersForm.valueChanges, {
    initialValue: this.filtersForm.getRawValue(),
  });

  protected readonly hasActiveFilters = computed(() => {
    const f = this.filters();
    return (f.season ?? ALL_SEASONS) !== ALL_SEASONS || (f.status ?? 'all') !== 'all';
  });

  protected readonly levelLabel = getCompetitionLevelLabel;
  protected readonly statusLabel = getCompetitionStatusLabel;
  protected readonly disciplineLabel = getDisciplineLabel;
  protected readonly placementLabel = getPlacementLabel;
  protected readonly resultColumns: readonly string[] = [
    'athlete',
    'discipline',
    'placement',
    'categoryCount',
    'points',
    'actions',
  ];

  private readonly athleteMap = computed(
    () => new Map(this.store.athletes().map((athlete) => [athlete.id, athlete.fullName])),
  );

  protected readonly filteredCompetitions = computed(() => {
    const f = this.filters();
    const season = f.season ?? ALL_SEASONS;
    const status = f.status ?? 'all';
    return this.store
      .competitions()
      .filter((comp) => {
        if (season !== ALL_SEASONS && comp.season !== season) {
          return false;
        }
        if (status !== 'all' && comp.status !== status) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  });

  protected resetFilters(): void {
    this.filtersForm.reset({ season: ALL_SEASONS, status: 'all' });
  }

  protected resultsFor(competitionId: string): readonly CompetitionResult[] {
    return this.store.results().filter((res) => res.competitionId === competitionId);
  }

  protected athleteName(athleteId: string): string {
    return this.athleteMap().get(athleteId) ?? 'Невідомо';
  }

  protected resultPoints(res: CompetitionResult): string {
    return formatPoints(calculateCompetitionPoints(res.placement, res.categoryAthletesCount));
  }

  protected openCreateCompetition(): void {
    const ref = this.dialog.open<
      CompetitionDialogComponent,
      CompetitionDialogData,
      CompetitionPayload
    >(CompetitionDialogComponent, { data: { competition: null }, maxWidth: '600px' });
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((payload) => {
        if (!payload) {
          return;
        }
        void this.handleCreateCompetition(payload);
      });
  }

  protected openEditCompetition(competition: Competition): void {
    const ref = this.dialog.open<
      CompetitionDialogComponent,
      CompetitionDialogData,
      CompetitionPayload
    >(CompetitionDialogComponent, { data: { competition }, maxWidth: '600px' });
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((payload) => {
        if (!payload) {
          return;
        }
        void this.handleUpdateCompetition(competition.id, payload);
      });
  }

  protected openAddResult(competitionId: string): void {
    const ref = this.dialog.open<ResultDialogComponent, ResultDialogData, ResultPayload>(
      ResultDialogComponent,
      { data: { competitionId, result: null }, maxWidth: '580px' },
    );
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((payload) => {
        if (!payload) {
          return;
        }
        void this.handleAddResult(payload);
      });
  }

  protected openEditResult(competitionId: string, result: CompetitionResult): void {
    const ref = this.dialog.open<ResultDialogComponent, ResultDialogData, ResultPayload>(
      ResultDialogComponent,
      { data: { competitionId, result }, maxWidth: '580px' },
    );
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((payload) => {
        if (!payload) {
          return;
        }
        void this.handleUpdateResult(result.id, payload);
      });
  }

  protected deleteResult(result: CompetitionResult): void {
    const ref = this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(
      ConfirmDialogComponent,
      {
        data: {
          title: 'Видалити результат?',
          message: `Видалити запис результату для спортсмена «${this.athleteName(result.athleteId)}» (${result.categoryLabel})?`,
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
        void this.handleDeleteResult(result.id);
      });
  }

  private async handleCreateCompetition(payload: CompetitionPayload): Promise<void> {
    const res = await this.store.addCompetition(payload);
    this.snackBar.open(res.ok ? 'Змагання додано.' : (res.error ?? 'Помилка.'), 'OK', {
      duration: 3000,
    });
  }

  private async handleUpdateCompetition(
    competitionId: string,
    payload: CompetitionPayload,
  ): Promise<void> {
    const res = await this.store.updateCompetition(competitionId, payload);
    this.snackBar.open(res.ok ? 'Змагання оновлено.' : (res.error ?? 'Помилка.'), 'OK', {
      duration: 3000,
    });
  }

  private async handleAddResult(payload: ResultPayload): Promise<void> {
    const res = await this.store.addResult(payload);
    this.snackBar.open(res.ok ? 'Результат додано.' : (res.error ?? 'Помилка.'), 'OK', {
      duration: 3000,
    });
  }

  private async handleUpdateResult(resultId: string, payload: ResultPayload): Promise<void> {
    const res = await this.store.updateResult(resultId, payload);
    this.snackBar.open(res.ok ? 'Результат оновлено.' : (res.error ?? 'Помилка.'), 'OK', {
      duration: 3000,
    });
  }

  private async handleDeleteResult(resultId: string): Promise<void> {
    const res = await this.store.deleteResult(resultId);
    this.snackBar.open(res.ok ? 'Результат видалено.' : (res.error ?? 'Помилка.'), 'OK', {
      duration: 2800,
    });
  }
}
