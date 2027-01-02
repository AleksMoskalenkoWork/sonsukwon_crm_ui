import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';

import { ApplicationStatus, TournamentApplication } from '../../core/models/crm.models';
import { AuthService } from '../../core/services/auth.service';
import { ApplicationPayload, CrmStoreService } from '../../core/services/crm-store.service';
import { getApplicationStatusLabel, getDisciplineLabel } from '../../core/utils/scoring.util';
import { BeltBadgeComponent } from '../../shared/components/belt-badge/belt-badge.component';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { ApplicationDialogComponent, ApplicationDialogData } from './application-dialog.component';

@Component({
  selector: 'app-applications',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    MatTableModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatSelectModule,
    MatTooltipModule,
    PageHeaderComponent,
    BeltBadgeComponent,
  ],
  template: `
    <div class="page-container">
      <app-page-header
        title="Заявки на турнір"
        subtitle="Подача заявок від тренерів та погодження складу команди Головним адміном"
      >
        @if (auth.canSubmitApplications()) {
          <button mat-flat-button type="button" (click)="openCreateDialog()">
            <mat-icon aria-hidden="true">add</mat-icon>
            Подати заявку
          </button>
        }
      </app-page-header>

      <form class="filter-bar" [formGroup]="filtersForm" aria-label="Фільтри заявок">
        <mat-form-field appearance="outline" class="filter-field">
          <mat-label>Турнір</mat-label>
          <mat-select formControlName="competitionId">
            <mat-option value="all">Усі турніри</mat-option>
            @for (comp of store.competitions(); track comp.id) {
              <mat-option [value]="comp.id">{{ comp.name }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline" class="filter-field">
          <mat-label>Статус заявки</mat-label>
          <mat-select formControlName="status">
            <mat-option value="all">Усі</mat-option>
            <mat-option value="pending">На розгляді</mat-option>
            <mat-option value="approved">Підтверджено</mat-option>
            <mat-option value="rejected">Відхилено</mat-option>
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

      <section class="surface-card">
        @if (filteredApplications().length === 0) {
          <div class="empty-state">
            <mat-icon aria-hidden="true">assignment</mat-icon>
            <span>
              {{
                hasActiveFilters()
                  ? 'За обраними фільтрами заявок немає.'
                  : 'Заявок на турніри ще не подано.'
              }}
            </span>
            @if (hasActiveFilters()) {
              <button mat-stroked-button type="button" (click)="resetFilters()">
                <mat-icon aria-hidden="true">filter_alt_off</mat-icon>
                Скинути фільтри
              </button>
            } @else if (auth.canSubmitApplications()) {
              <button mat-flat-button type="button" (click)="openCreateDialog()">
                <mat-icon aria-hidden="true">add</mat-icon>
                Подати заявку
              </button>
            }
          </div>
        } @else {
          <div class="table-wrapper">
            <table
              mat-table
              [dataSource]="filteredApplications()"
              class="data-table"
              aria-label="Заявки на турніри"
            >
              <ng-container matColumnDef="competition">
                <th mat-header-cell *matHeaderCellDef>Турнір</th>
                <td mat-cell *matCellDef="let app">
                  <div class="cell-primary">{{ competitionName(app.competitionId) }}</div>
                  <div class="cell-secondary">Подано: {{ app.createdAt | date: 'dd.MM.yyyy' }}</div>
                </td>
              </ng-container>

              <ng-container matColumnDef="athlete">
                <th mat-header-cell *matHeaderCellDef>Спортсмен</th>
                <td mat-cell *matCellDef="let app">
                  <div class="cell-primary">{{ athleteName(app.athleteId) }}</div>
                  @if (store.getAthleteById(app.athleteId); as ath) {
                    <app-belt-badge [rank]="ath.beltRank" [compact]="true" />
                  }
                </td>
              </ng-container>

              <ng-container matColumnDef="disciplines">
                <th mat-header-cell *matHeaderCellDef>Дисципліни / Вага</th>
                <td mat-cell *matCellDef="let app">
                  <div>{{ formatDisciplines(app.disciplines) }}</div>
                  <div class="cell-secondary">{{ app.weightKg }} кг</div>
                </td>
              </ng-container>

              <ng-container matColumnDef="submittedBy">
                <th mat-header-cell *matHeaderCellDef>Хто подав</th>
                <td mat-cell *matCellDef="let app">
                  <div>{{ app.submittedByName }}</div>
                  @if (app.comment) {
                    <div class="cell-secondary">{{ app.comment }}</div>
                  }
                </td>
              </ng-container>

              <ng-container matColumnDef="status">
                <th mat-header-cell *matHeaderCellDef>Статус</th>
                <td mat-cell *matCellDef="let app">
                  <span class="status-badge" [class]="'status-badge status-' + app.status">
                    {{ statusLabel(app.status) }}
                  </span>
                </td>
              </ng-container>

              <ng-container matColumnDef="actions">
                <th mat-header-cell *matHeaderCellDef>Дії</th>
                <td mat-cell *matCellDef="let app">
                  <div class="actions-cell">
                    @if (auth.canApproveApplications() && app.status !== 'approved') {
                      <button
                        mat-icon-button
                        type="button"
                        (click)="setStatus(app, 'approved')"
                        matTooltip="Підтвердити заявку"
                        [attr.aria-label]="'Підтвердити заявку: ' + athleteName(app.athleteId)"
                      >
                        <mat-icon aria-hidden="true">check_circle</mat-icon>
                      </button>
                    }
                    @if (auth.canApproveApplications() && app.status !== 'rejected') {
                      <button
                        mat-icon-button
                        type="button"
                        (click)="setStatus(app, 'rejected')"
                        matTooltip="Відхилити заявку"
                        [attr.aria-label]="'Відхилити заявку: ' + athleteName(app.athleteId)"
                      >
                        <mat-icon aria-hidden="true">cancel</mat-icon>
                      </button>
                    }
                    @if (auth.canWithdrawApplication(app, store.getAthleteById(app.athleteId))) {
                      <button
                        mat-icon-button
                        type="button"
                        (click)="withdraw(app)"
                        matTooltip="Відкликати заявку"
                        [attr.aria-label]="'Відкликати заявку: ' + athleteName(app.athleteId)"
                      >
                        <mat-icon aria-hidden="true">delete_outline</mat-icon>
                      </button>
                    }
                  </div>
                </td>
              </ng-container>

              <tr mat-header-row *matHeaderRowDef="displayedColumns"></tr>
              <tr mat-row *matRowDef="let row; columns: displayedColumns"></tr>
            </table>
          </div>
        }
      </section>
    </div>
  `,
})
export class ApplicationsComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly competitionId = input<string>();

  protected readonly store = inject(CrmStoreService);
  protected readonly auth = inject(AuthService);
  protected readonly statusLabel = getApplicationStatusLabel;
  protected readonly displayedColumns: readonly string[] = [
    'competition',
    'athlete',
    'disciplines',
    'submittedBy',
    'status',
    'actions',
  ];

  protected readonly filtersForm = this.fb.group({
    competitionId: ['all'],
    status: this.fb.control<'all' | ApplicationStatus>('all'),
  });

  private readonly filters = toSignal(this.filtersForm.valueChanges, {
    initialValue: this.filtersForm.getRawValue(),
  });

  protected readonly hasActiveFilters = computed(() => {
    const f = this.filters();
    return (f.competitionId ?? 'all') !== 'all' || (f.status ?? 'all') !== 'all';
  });

  protected readonly filteredApplications = computed(() => {
    const f = this.filters();
    const activeCompFilter = f.competitionId ?? 'all';
    const status = f.status ?? 'all';

    return this.store.applications().filter((app) => {
      if (!this.auth.canViewApplication(app, this.store.getAthleteById(app.athleteId))) {
        return false;
      }
      if (activeCompFilter !== 'all' && app.competitionId !== activeCompFilter) {
        return false;
      }
      if (status !== 'all' && app.status !== status) {
        return false;
      }
      return true;
    });
  });

  constructor() {
    effect(() => {
      const queryComp = this.competitionId();
      this.filtersForm.controls.competitionId.setValue(queryComp ?? 'all');
    });
  }

  protected competitionName(id: string): string {
    return this.store.getCompetitionById(id)?.name ?? 'Турнір';
  }

  protected athleteName(id: string): string {
    return this.store.getAthleteById(id)?.fullName ?? 'Невідомо';
  }

  protected formatDisciplines(items: TournamentApplication['disciplines']): string {
    return items.map((item) => getDisciplineLabel(item)).join(', ');
  }

  protected openCreateDialog(): void {
    const ref = this.dialog.open<
      ApplicationDialogComponent,
      ApplicationDialogData,
      ApplicationPayload
    >(ApplicationDialogComponent, {
      data: { defaultCompetitionId: this.competitionId() ?? null },
      maxWidth: '580px',
    });
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((payload) => {
        if (!payload) {
          return;
        }
        void this.handleSubmitApplication(payload);
      });
  }

  protected setStatus(application: TournamentApplication, status: ApplicationStatus): void {
    void this.handleSetStatus(application, status);
  }

  protected resetFilters(): void {
    this.filtersForm.reset({ competitionId: 'all', status: 'all' });
  }

  protected withdraw(application: TournamentApplication): void {
    const ref = this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(
      ConfirmDialogComponent,
      {
        data: {
          title: 'Відкликати заявку?',
          message: `Відкликати заявку спортсмена «${this.athleteName(application.athleteId)}» на турнір «${this.competitionName(application.competitionId)}»?`,
          confirmLabel: 'Відкликати',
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
        void this.handleWithdrawApplication(application.id);
      });
  }

  private async handleSubmitApplication(payload: ApplicationPayload): Promise<void> {
    const res = await this.store.submitApplication(payload);
    this.snackBar.open(res.ok ? 'Заявку успішно подано.' : (res.error ?? 'Помилка.'), 'OK', {
      duration: 3000,
    });
  }

  private async handleSetStatus(
    application: TournamentApplication,
    status: ApplicationStatus,
  ): Promise<void> {
    const res = await this.store.updateApplicationStatus(application.id, status);
    this.snackBar.open(
      res.ok ? `Статус змінено: ${getApplicationStatusLabel(status)}.` : (res.error ?? 'Помилка.'),
      'OK',
      { duration: 2800 },
    );
  }

  private async handleWithdrawApplication(applicationId: string): Promise<void> {
    const res = await this.store.withdrawApplication(applicationId);
    this.snackBar.open(res.ok ? 'Заявку відкликано.' : (res.error ?? 'Помилка.'), 'OK', {
      duration: 2800,
    });
  }
}
