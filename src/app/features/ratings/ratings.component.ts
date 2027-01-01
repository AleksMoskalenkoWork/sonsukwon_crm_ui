import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatTabsModule } from '@angular/material/tabs';

import { getBeltDefinition } from '../../core/models/belt.model';
import { AuthService } from '../../core/services/auth.service';
import { CrmStoreService } from '../../core/services/crm-store.service';
import {
  ALL_SEASONS,
  compareByCompetitionsCount,
  computeAthleteRatings,
  formatPoints,
} from '../../core/utils/scoring.util';
import { BeltBadgeComponent } from '../../shared/components/belt-badge/belt-badge.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';

@Component({
  selector: 'app-ratings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatTabsModule,
    MatTableModule,
    MatFormFieldModule,
    MatSelectModule,
    MatIconModule,
    PageHeaderComponent,
    BeltBadgeComponent,
  ],
  template: `
    <div class="page-container">
      <app-page-header
        title="Рейтинг змагань"
        subtitle="Загальний рейтинг спортсменів за зайнятими місцями та за кількістю участей у змаганнях"
      />

      <form class="filter-bar" [formGroup]="filtersForm" aria-label="Фільтри рейтингу">
        <mat-form-field appearance="outline" class="filter-field">
          <mat-label>Сезон</mat-label>
          <mat-select formControlName="season">
            <mat-option [value]="allSeasons">Усі сезони</mat-option>
            @for (season of store.seasons(); track season) {
              <mat-option [value]="season">{{ season }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        @if (!auth.hasOwnRatingsScopeOnly()) {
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
          <mat-label>Група поясів</mat-label>
          <mat-select formControlName="beltGroup">
            <mat-option value="all">Усі пояси</mat-option>
            <mat-option value="color">Кольорові (10–1 куп)</mat-option>
            <mat-option value="dan">Чорні пояси (Дани)</mat-option>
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

      <mat-tab-group class="surface-card" animationDuration="150ms">
        <mat-tab label="За зайнятими місцями">
          <div class="tab-wrap">
            @if (byPlacement().length === 0) {
              <div class="empty-state">
                <mat-icon aria-hidden="true">leaderboard</mat-icon>
                <span>
                  {{
                    hasActiveFilters()
                      ? 'За вибраними фільтрами немає записів рейтингу.'
                      : 'Даних для рейтингу змагань ще немає.'
                  }}
                </span>
                @if (hasActiveFilters()) {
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
                  [dataSource]="byPlacement()"
                  class="data-table"
                  aria-label="Рейтинг спортсменів за зайнятими місцями"
                >
                  <ng-container matColumnDef="rank">
                    <th mat-header-cell *matHeaderCellDef>#</th>
                    <td mat-cell *matCellDef="let row; let i = index">
                      <span class="rank-badge" [class]="'rank-badge rank-' + (i + 1)">{{
                        i + 1
                      }}</span>
                    </td>
                  </ng-container>

                  <ng-container matColumnDef="athlete">
                    <th mat-header-cell *matHeaderCellDef>Спортсмен</th>
                    <td mat-cell *matCellDef="let row">
                      <div class="cell-primary">{{ row.athlete.fullName }}</div>
                      <div class="cell-secondary">{{ row.coachName }}</div>
                    </td>
                  </ng-container>

                  <ng-container matColumnDef="belt">
                    <th mat-header-cell *matHeaderCellDef>Пояс</th>
                    <td mat-cell *matCellDef="let row">
                      <app-belt-badge [rank]="row.athlete.beltRank" [compact]="true" />
                    </td>
                  </ng-container>

                  <ng-container matColumnDef="golds">
                    <th mat-header-cell *matHeaderCellDef>1 м. (≥2 / 1)</th>
                    <td mat-cell *matCellDef="let row">
                      {{ row.firstPlaceMulti }} / {{ row.firstPlaceSolo }}
                    </td>
                  </ng-container>

                  <ng-container matColumnDef="silver">
                    <th mat-header-cell *matHeaderCellDef>2 м.</th>
                    <td mat-cell *matCellDef="let row">{{ row.secondPlace }}</td>
                  </ng-container>

                  <ng-container matColumnDef="bronze">
                    <th mat-header-cell *matHeaderCellDef>3 м.</th>
                    <td mat-cell *matCellDef="let row">{{ row.thirdPlace }}</td>
                  </ng-container>

                  <ng-container matColumnDef="none">
                    <th mat-header-cell *matHeaderCellDef>Без м.</th>
                    <td mat-cell *matCellDef="let row">{{ row.noPlace }}</td>
                  </ng-container>

                  <ng-container matColumnDef="competitions">
                    <th mat-header-cell *matHeaderCellDef>Змагань</th>
                    <td mat-cell *matCellDef="let row">{{ row.competitionsCount }}</td>
                  </ng-container>

                  <ng-container matColumnDef="points">
                    <th mat-header-cell *matHeaderCellDef>Бали</th>
                    <td mat-cell *matCellDef="let row">
                      <span class="points-pill">{{ formatPoints(row.totalPoints) }} б.</span>
                    </td>
                  </ng-container>

                  <tr mat-header-row *matHeaderRowDef="placementColumns"></tr>
                  <tr mat-row *matRowDef="let row; columns: placementColumns"></tr>
                </table>
              </div>
            }
          </div>
        </mat-tab>

        <mat-tab label="За кількістю змагань">
          <div class="tab-wrap">
            @if (byCompetitions().length === 0) {
              <div class="empty-state">
                <mat-icon aria-hidden="true">leaderboard</mat-icon>
                <span>
                  {{
                    hasActiveFilters()
                      ? 'За вибраними фільтрами немає записів рейтингу.'
                      : 'Даних для рейтингу за кількістю змагань ще немає.'
                  }}
                </span>
                @if (hasActiveFilters()) {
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
                  [dataSource]="byCompetitions()"
                  class="data-table"
                  aria-label="Рейтинг спортсменів за кількістю змагань"
                >
                  <ng-container matColumnDef="rank">
                    <th mat-header-cell *matHeaderCellDef>#</th>
                    <td mat-cell *matCellDef="let row; let i = index">
                      <span class="rank-badge" [class]="'rank-badge rank-' + (i + 1)">{{
                        i + 1
                      }}</span>
                    </td>
                  </ng-container>

                  <ng-container matColumnDef="athlete">
                    <th mat-header-cell *matHeaderCellDef>Спортсмен</th>
                    <td mat-cell *matCellDef="let row">
                      <div class="cell-primary">{{ row.athlete.fullName }}</div>
                      <div class="cell-secondary">{{ row.coachName }}</div>
                    </td>
                  </ng-container>

                  <ng-container matColumnDef="belt">
                    <th mat-header-cell *matHeaderCellDef>Пояс</th>
                    <td mat-cell *matCellDef="let row">
                      <app-belt-badge [rank]="row.athlete.beltRank" [compact]="true" />
                    </td>
                  </ng-container>

                  <ng-container matColumnDef="competitions">
                    <th mat-header-cell *matHeaderCellDef>Турнірів</th>
                    <td mat-cell *matCellDef="let row">
                      <strong>{{ row.competitionsCount }}</strong>
                    </td>
                  </ng-container>

                  <ng-container matColumnDef="entries">
                    <th mat-header-cell *matHeaderCellDef>Усього виступів</th>
                    <td mat-cell *matCellDef="let row">{{ row.entriesCount }}</td>
                  </ng-container>

                  <ng-container matColumnDef="points">
                    <th mat-header-cell *matHeaderCellDef>Бали</th>
                    <td mat-cell *matCellDef="let row">
                      <span class="points-pill">{{ formatPoints(row.totalPoints) }} б.</span>
                    </td>
                  </ng-container>

                  <tr mat-header-row *matHeaderRowDef="competitionColumns"></tr>
                  <tr mat-row *matRowDef="let row; columns: competitionColumns"></tr>
                </table>
              </div>
            }
          </div>
        </mat-tab>
      </mat-tab-group>
    </div>
  `,
  styles: `
    .tab-wrap {
      padding: 8px 0 4px;
    }
  `,
})
export class RatingsComponent {
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly store = inject(CrmStoreService);
  protected readonly auth = inject(AuthService);
  protected readonly allSeasons = ALL_SEASONS;
  protected readonly formatPoints = formatPoints;

  protected readonly filtersForm = this.fb.group({
    season: [this.store.selectedSeason()],
    coachId: ['all'],
    beltGroup: this.fb.control<'all' | 'color' | 'dan'>('all'),
  });

  private readonly filters = toSignal(this.filtersForm.valueChanges, {
    initialValue: this.filtersForm.getRawValue(),
  });

  protected readonly hasActiveFilters = computed(() => {
    const f = this.filters();
    return (
      (f.coachId ?? 'all') !== 'all' ||
      (f.beltGroup ?? 'all') !== 'all' ||
      (f.season ?? this.store.selectedSeason()) !== this.store.selectedSeason()
    );
  });

  protected readonly placementColumns: readonly string[] = [
    'rank',
    'athlete',
    'belt',
    'golds',
    'silver',
    'bronze',
    'none',
    'competitions',
    'points',
  ];

  protected readonly competitionColumns: readonly string[] = [
    'rank',
    'athlete',
    'belt',
    'competitions',
    'entries',
    'points',
  ];

  protected readonly byPlacement = computed(() => {
    const f = this.filters();
    const coachId = this.auth.hasOwnRatingsScopeOnly()
      ? (this.auth.currentCoachId() ?? '__none__')
      : (f.coachId ?? 'all');
    const beltGroup = f.beltGroup ?? 'all';
    const season = f.season ?? this.store.selectedSeason();
    return computeAthleteRatings(
      this.store.athletes(),
      this.store.coaches(),
      this.store.competitions(),
      this.store.results(),
      this.store.seasonApprovals(),
      season,
    ).filter((row) => {
      if (coachId !== 'all' && row.athlete.coachId !== coachId) {
        return false;
      }
      const isDan = getBeltDefinition(row.athlete.beltRank).isDan;
      if (beltGroup === 'color' && isDan) {
        return false;
      }
      if (beltGroup === 'dan' && !isDan) {
        return false;
      }
      return true;
    });
  });

  protected readonly byCompetitions = computed(() =>
    [...this.byPlacement()].sort(compareByCompetitionsCount),
  );

  constructor() {
    effect(() => {
      const globalSeason = this.store.selectedSeason();
      this.filtersForm.controls.season.setValue(globalSeason);
    });
  }

  protected resetFilters(): void {
    this.filtersForm.reset({
      season: this.store.selectedSeason(),
      coachId: 'all',
      beltGroup: 'all',
    });
  }
}
