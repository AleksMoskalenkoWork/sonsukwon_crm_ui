import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatTabsModule } from '@angular/material/tabs';

import { getBeltDefinition } from '../../core/models/belt.model';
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
    FormsModule,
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

      <div class="filter-bar">
        <mat-form-field appearance="outline" class="filter-field">
          <mat-label>Сезон</mat-label>
          <mat-select [ngModel]="seasonFilter()" (ngModelChange)="seasonFilter.set($event)">
            <mat-option [value]="allSeasons">Усі сезони</mat-option>
            @for (season of store.seasons(); track season) {
              <mat-option [value]="season">{{ season }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline" class="filter-field">
          <mat-label>Тренер</mat-label>
          <mat-select [ngModel]="coachFilter()" (ngModelChange)="coachFilter.set($event)">
            <mat-option value="all">Усі тренери</mat-option>
            @for (coach of store.coaches(); track coach.id) {
              <mat-option [value]="coach.id">{{ coach.fullName }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline" class="filter-field">
          <mat-label>Група поясів</mat-label>
          <mat-select [ngModel]="beltGroupFilter()" (ngModelChange)="beltGroupFilter.set($event)">
            <mat-option value="all">Усі пояси</mat-option>
            <mat-option value="color">Кольорові (10–1 куп)</mat-option>
            <mat-option value="dan">Чорні пояси (Дани)</mat-option>
          </mat-select>
        </mat-form-field>
      </div>

      <mat-tab-group class="surface-card" animationDuration="150ms">
        <mat-tab label="За зайнятими місцями">
          <div class="tab-wrap">
            <div class="table-wrapper">
              <table mat-table [dataSource]="byPlacement()" class="data-table">
                <ng-container matColumnDef="rank">
                  <th mat-header-cell *matHeaderCellDef>#</th>
                  <td mat-cell *matCellDef="let row; let i = index">
                    <span class="rank-badge" [class]="'rank-badge rank-' + (i + 1)">{{ i + 1 }}</span>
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
          </div>
        </mat-tab>

        <mat-tab label="За кількістю змагань">
          <div class="tab-wrap">
            <div class="table-wrapper">
              <table mat-table [dataSource]="byCompetitions()" class="data-table">
                <ng-container matColumnDef="rank">
                  <th mat-header-cell *matHeaderCellDef>#</th>
                  <td mat-cell *matCellDef="let row; let i = index">
                    <span class="rank-badge" [class]="'rank-badge rank-' + (i + 1)">{{ i + 1 }}</span>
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
  protected readonly store = inject(CrmStoreService);
  protected readonly allSeasons = ALL_SEASONS;
  protected readonly formatPoints = formatPoints;

  protected readonly seasonFilter = signal<string>(this.store.selectedSeason());
  protected readonly coachFilter = signal('all');
  protected readonly beltGroupFilter = signal<'all' | 'color' | 'dan'>('all');

  protected readonly placementColumns = [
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

  protected readonly competitionColumns = [
    'rank',
    'athlete',
    'belt',
    'competitions',
    'entries',
    'points',
  ];

  protected readonly byPlacement = computed(() => {
    const coachId = this.coachFilter();
    const beltGroup = this.beltGroupFilter();
    return computeAthleteRatings(
      this.store.athletes(),
      this.store.coaches(),
      this.store.competitions(),
      this.store.results(),
      this.store.seasonApprovals(),
      this.seasonFilter(),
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
}
