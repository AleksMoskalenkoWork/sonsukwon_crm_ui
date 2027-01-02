import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';

import { BELT_DEFINITIONS } from '../../core/models/belt.model';
import { Athlete } from '../../core/models/crm.models';
import { AuthService } from '../../core/services/auth.service';
import { AthletePayload, CrmStoreService } from '../../core/services/crm-store.service';
import { calculateAge } from '../../core/utils/scoring.util';
import { BeltBadgeComponent } from '../../shared/components/belt-badge/belt-badge.component';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { AthleteDialogComponent, AthleteDialogData } from './athlete-dialog.component';

@Component({
  selector: 'app-athletes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    MatTableModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatTooltipModule,
    PageHeaderComponent,
    BeltBadgeComponent,
  ],
  template: `
    <div class="page-container">
      <app-page-header
        title="База спортсменів"
        subtitle="Пояси (колір і куп/дан), вага, дата народження, статус членства та редагування профілів"
      >
        @if (auth.canCreateAthlete()) {
          <button mat-flat-button type="button" (click)="openCreateDialog()">
            <mat-icon aria-hidden="true">person_add</mat-icon>
            Додати спортсмена
          </button>
        }
      </app-page-header>

      <form class="filter-bar" [formGroup]="filtersForm" aria-label="Фільтри спортсменів">
        <mat-form-field appearance="outline" class="filter-field-search">
          <mat-label>Пошук за ПІБ або приміткою</mat-label>
          <mat-icon matPrefix aria-hidden="true">search</mat-icon>
          <input matInput formControlName="searchTerm" placeholder="Введіть ім'я..." />
          @if (filtersForm.controls.searchTerm.value.length > 0) {
            <button
              mat-icon-button
              matSuffix
              type="button"
              aria-label="Очистити пошук"
              (click)="filtersForm.controls.searchTerm.setValue('')"
            >
              <mat-icon aria-hidden="true">close</mat-icon>
            </button>
          }
        </mat-form-field>

        @if (!auth.hasOwnAthletesScopeOnly()) {
          <mat-form-field appearance="outline" class="filter-field">
            <mat-label>Тренер</mat-label>
            <mat-select formControlName="coachId">
              <mat-option value="all">Усі тренери</mat-option>
              @for (coach of store.coaches(); track coach.id) {
                <mat-option [value]="coach.id">{{ coach.fullName }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        }

        <mat-form-field appearance="outline" class="filter-field">
          <mat-label>Пояс</mat-label>
          <mat-select formControlName="beltRank">
            <mat-option value="all">Усі пояси</mat-option>
            @for (belt of belts; track belt.rank) {
              <mat-option [value]="belt.rank">{{ belt.label }} · {{ belt.colorName }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline" class="filter-field">
          <mat-label>Статус</mat-label>
          <mat-select formControlName="status">
            <mat-option value="all">Усі</mat-option>
            <mat-option value="active">Активні</mat-option>
            <mat-option value="inactive">Неактивні</mat-option>
          </mat-select>
        </mat-form-field>

        @if (!auth.isHeadAdmin() && !auth.hasOwnAthletesScopeOnly()) {
          <mat-slide-toggle class="only-mine-toggle" formControlName="onlyMine">
            Тільки мої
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
      </form>

      <section class="surface-card">
        <div class="table-meta">
          <span
            >Знайдено спортсменів: <strong>{{ filteredAthletes().length }}</strong></span
          >
          <span
            >Активних: <strong>{{ filteredActiveCount() }}</strong></span
          >
        </div>

        @if (filteredAthletes().length === 0) {
          <div class="empty-state">
            <mat-icon aria-hidden="true">person_search</mat-icon>
            <span>
              {{
                store.athletes().length === 0
                  ? 'Спортсменів ще не додано.'
                  : 'За вибраними фільтрами спортсменів не знайдено.'
              }}
            </span>
            @if (store.athletes().length === 0 && auth.canCreateAthlete()) {
              <button mat-flat-button type="button" (click)="openCreateDialog()">
                <mat-icon aria-hidden="true">person_add</mat-icon>
                Додати спортсмена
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
              [dataSource]="filteredAthletes()"
              class="data-table"
              aria-label="Список спортсменів"
            >
              <ng-container matColumnDef="fullName">
                <th mat-header-cell *matHeaderCellDef>Спортсмен</th>
                <td mat-cell *matCellDef="let athlete">
                  <div class="cell-primary">{{ athlete.fullName }}</div>
                  <div class="cell-secondary">
                    {{ athlete.phone || 'Без телефону' }}
                    @if (athlete.notes) {
                      · {{ athlete.notes }}
                    }
                  </div>
                </td>
              </ng-container>

              <ng-container matColumnDef="belt">
                <th mat-header-cell *matHeaderCellDef>Пояс / куп</th>
                <td mat-cell *matCellDef="let athlete">
                  <app-belt-badge [rank]="athlete.beltRank" />
                </td>
              </ng-container>

              <ng-container matColumnDef="weight">
                <th mat-header-cell *matHeaderCellDef>Вага</th>
                <td mat-cell *matCellDef="let athlete">{{ athlete.weightKg }} кг</td>
              </ng-container>

              <ng-container matColumnDef="birthDate">
                <th mat-header-cell *matHeaderCellDef>Дата народження</th>
                <td mat-cell *matCellDef="let athlete">
                  <div>{{ athlete.birthDate | date: 'dd.MM.yyyy' }}</div>
                  <div class="cell-secondary">{{ age(athlete.birthDate) }} р.</div>
                </td>
              </ng-container>

              <ng-container matColumnDef="coach">
                <th mat-header-cell *matHeaderCellDef>Тренер</th>
                <td mat-cell *matCellDef="let athlete">{{ coachName(athlete.coachId) }}</td>
              </ng-container>

              <ng-container matColumnDef="status">
                <th mat-header-cell *matHeaderCellDef>Статус</th>
                <td mat-cell *matCellDef="let athlete">
                  <span
                    class="status-badge"
                    [class.status-active]="athlete.active"
                    [class.status-inactive]="!athlete.active"
                  >
                    {{ athlete.active ? 'Активний' : 'Неактивний' }}
                  </span>
                </td>
              </ng-container>

              <ng-container matColumnDef="actions">
                <th mat-header-cell *matHeaderCellDef>Дії</th>
                <td mat-cell *matCellDef="let athlete">
                  <div class="actions-cell">
                    @if (auth.canEditAthlete(athlete)) {
                      <button
                        mat-icon-button
                        type="button"
                        (click)="openEditDialog(athlete)"
                        matTooltip="Редагувати профіль"
                        [attr.aria-label]="'Редагувати ' + athlete.fullName"
                      >
                        <mat-icon aria-hidden="true">edit</mat-icon>
                      </button>
                    } @else {
                      <span
                        class="locked-icon-wrap"
                        role="img"
                        aria-label="Лише перегляд (спортсмен іншого тренера)"
                        matTooltip="Лише перегляд (спортсмен іншого тренера)"
                      >
                        <mat-icon class="locked-icon" aria-hidden="true">lock</mat-icon>
                      </span>
                    }
                    @if (auth.canDeleteAthlete()) {
                      <button
                        mat-icon-button
                        type="button"
                        (click)="deleteAthlete(athlete)"
                        matTooltip="Видалити спортсмена"
                        [attr.aria-label]="'Видалити ' + athlete.fullName"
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
  styles: `
    .only-mine-toggle {
      margin-bottom: 16px;
    }

    .table-meta {
      display: flex;
      gap: 20px;
      padding: 12px 16px;
      border-bottom: 1px solid var(--crm-border);
      font-size: 0.85rem;
      color: var(--crm-text-muted);
    }

    .locked-icon-wrap {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 40px;
      height: 40px;
    }

    .locked-icon {
      color: #64748b;
      font-size: 20px;
      width: 20px;
      height: 20px;
    }
  `,
})
export class AthletesComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly store = inject(CrmStoreService);
  protected readonly auth = inject(AuthService);
  protected readonly belts = BELT_DEFINITIONS;
  protected readonly displayedColumns: readonly string[] = [
    'fullName',
    'belt',
    'weight',
    'birthDate',
    'coach',
    'status',
    'actions',
  ];

  protected readonly filtersForm = this.fb.group({
    searchTerm: [''],
    coachId: ['all'],
    beltRank: ['all'],
    status: this.fb.control<'all' | 'active' | 'inactive'>('all'),
    onlyMine: [false],
  });

  private readonly filters = toSignal(this.filtersForm.valueChanges, {
    initialValue: this.filtersForm.getRawValue(),
  });

  protected readonly hasActiveFilters = computed(() => {
    const f = this.filters();
    return (
      (f.searchTerm ?? '').trim().length > 0 ||
      (f.coachId ?? 'all') !== 'all' ||
      (f.beltRank ?? 'all') !== 'all' ||
      (f.status ?? 'all') !== 'all' ||
      Boolean(f.onlyMine)
    );
  });

  protected readonly coachMap = computed(
    () => new Map(this.store.coaches().map((coach) => [coach.id, coach.fullName])),
  );

  protected readonly filteredAthletes = computed(() => {
    const f = this.filters();
    const query = (f.searchTerm ?? '').trim().toLowerCase();
    const coachId = f.coachId ?? 'all';
    const belt = f.beltRank ?? 'all';
    const status = f.status ?? 'all';
    const mineOnly =
      !this.auth.isHeadAdmin() && !this.auth.hasOwnAthletesScopeOnly() && Boolean(f.onlyMine);
    const currentCoachId = this.auth.currentCoachId();

    return this.store
      .athletes()
      .filter((athlete) => {
        if (!this.auth.canViewAthlete(athlete)) {
          return false;
        }
        if (mineOnly && athlete.coachId !== currentCoachId) {
          return false;
        }
        if (coachId !== 'all' && athlete.coachId !== coachId) {
          return false;
        }
        if (belt !== 'all' && athlete.beltRank !== belt) {
          return false;
        }
        if (status === 'active' && !athlete.active) {
          return false;
        }
        if (status === 'inactive' && athlete.active) {
          return false;
        }
        if (
          query &&
          !athlete.fullName.toLowerCase().includes(query) &&
          !athlete.notes.toLowerCase().includes(query)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'uk'));
  });

  protected readonly filteredActiveCount = computed(
    () => this.filteredAthletes().filter((athlete) => athlete.active).length,
  );

  protected resetFilters(): void {
    this.filtersForm.reset({
      searchTerm: '',
      coachId: 'all',
      beltRank: 'all',
      status: 'all',
      onlyMine: false,
    });
  }

  protected coachName(coachId: string): string {
    return this.coachMap().get(coachId) ?? 'Не призначено';
  }

  protected age(birthDate: string): number {
    return calculateAge(birthDate);
  }

  protected openCreateDialog(): void {
    const ref = this.dialog.open<AthleteDialogComponent, AthleteDialogData, AthletePayload>(
      AthleteDialogComponent,
      { data: { athlete: null }, maxWidth: '580px' },
    );
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((payload) => {
        if (!payload) {
          return;
        }
        void this.handleCreateAthlete(payload);
      });
  }

  protected openEditDialog(athlete: Athlete): void {
    const ref = this.dialog.open<AthleteDialogComponent, AthleteDialogData, AthletePayload>(
      AthleteDialogComponent,
      { data: { athlete }, maxWidth: '580px' },
    );
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((payload) => {
        if (!payload) {
          return;
        }
        void this.handleUpdateAthlete(athlete.id, payload);
      });
  }

  protected deleteAthlete(athlete: Athlete): void {
    const ref = this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(
      ConfirmDialogComponent,
      {
        data: {
          title: 'Видалити спортсмена?',
          message: `Спортсмена «${athlete.fullName}» буде видалено разом із його результатами, заявками, записами атестації та відвідуваністю.`,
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
        void this.handleDeleteAthlete(athlete);
      });
  }

  private async handleCreateAthlete(payload: AthletePayload): Promise<void> {
    const res = await this.store.addAthlete(payload);
    this.snackBar.open(
      res.ok ? 'Спортсмена успішно додано.' : (res.error ?? 'Помилка збереження.'),
      'OK',
      { duration: 3000 },
    );
  }

  private async handleUpdateAthlete(athleteId: string, payload: AthletePayload): Promise<void> {
    const res = await this.store.updateAthlete(athleteId, payload);
    this.snackBar.open(
      res.ok ? 'Профіль спортсмена оновлено.' : (res.error ?? 'Помилка оновлення.'),
      'OK',
      { duration: 3000 },
    );
  }

  private async handleDeleteAthlete(athlete: Athlete): Promise<void> {
    const res = await this.store.deleteAthlete(athlete.id);
    this.snackBar.open(
      res.ok ? `Спортсмена ${athlete.fullName} видалено.` : (res.error ?? 'Помилка видалення.'),
      'OK',
      { duration: 3000 },
    );
  }
}
