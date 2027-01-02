import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTabsModule } from '@angular/material/tabs';

import { AuthService } from '../../core/services/auth.service';
import { CrmStoreService } from '../../core/services/crm-store.service';
import {
  computeAthleteRatings,
  computeSeasonBestRatings,
  formatPoints,
} from '../../core/utils/scoring.util';
import { BeltBadgeComponent } from '../../shared/components/belt-badge/belt-badge.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';

@Component({
  selector: 'app-season-best',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatTabsModule,
    MatCardModule,
    MatTableModule,
    MatSlideToggleModule,
    MatIconModule,
    PageHeaderComponent,
    BeltBadgeComponent,
  ],
  template: `
    <div class="page-container">
      <app-page-header
        title="Кращий спортсмен сезону"
        [subtitle]="
          'Окремий залік сезону ' +
          store.selectedSeason() +
          ' — участь лише після підтвердження Головним адміном'
        "
      />

      <section class="surface-card scoring-legend" aria-label="Правила підрахунку балів">
        <div class="legend-title">
          <mat-icon aria-hidden="true">calculate</mat-icon>
          <span>Підрахунок балів за зайняті призові місця та участь у змаганнях</span>
        </div>
        <div class="legend-grid">
          <div class="legend-item legend-gold">
            <span class="legend-pts">3 б.</span>
            <span>1 місце (≥2 спортсмени)</span>
          </div>
          <div class="legend-item legend-solo">
            <span class="legend-pts">1,5 б.</span>
            <span>1 місце (1 спортсмен)</span>
          </div>
          <div class="legend-item legend-silver">
            <span class="legend-pts">2 б.</span>
            <span>2 місце</span>
          </div>
          <div class="legend-item legend-bronze">
            <span class="legend-pts">1 б.</span>
            <span>3 місце</span>
          </div>
          <div class="legend-item legend-part">
            <span class="legend-pts">0,5 б.</span>
            <span>Без місця</span>
          </div>
        </div>
      </section>

      <mat-tab-group class="surface-card" animationDuration="150ms">
        <mat-tab [label]="'Підтверджений рейтинг (' + seasonBestRows().length + ')'">
          <div class="tab-content">
            @if (seasonBestRows().length === 0) {
              <div class="empty-state">
                <mat-icon aria-hidden="true">emoji_events</mat-icon>
                <span
                  >Ще жоден спортсмен не підтверджений для участі в рейтингу сезону
                  {{ store.selectedSeason() }}.</span
                >
              </div>
            } @else {
              <div class="podium-grid">
                @for (row of podiumRows(); track row.athlete.id; let i = $index) {
                  <mat-card
                    class="podium-card"
                    [class]="'podium-card podium-' + (i + 1)"
                    appearance="outlined"
                  >
                    <div class="podium-top">
                      <span class="rank-badge" [class]="'rank-badge rank-' + (i + 1)">{{
                        i + 1
                      }}</span>
                      <span class="podium-label">
                        {{ i === 0 ? 'Лідер сезону' : i === 1 ? '2 місце' : '3 місце' }}
                      </span>
                    </div>
                    <div class="podium-name">{{ row.athlete.fullName }}</div>
                    <app-belt-badge [rank]="row.athlete.beltRank" />
                    <div class="podium-coach">{{ row.coachName }}</div>
                    <div class="podium-score">{{ formatPoints(row.totalPoints) }} б.</div>
                  </mat-card>
                }
              </div>

              <div class="table-wrapper">
                <table
                  mat-table
                  [dataSource]="seasonBestRows()"
                  class="data-table"
                  aria-label="Підтверджений рейтинг кращих спортсменів сезону"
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

                  <ng-container matColumnDef="firstMulti">
                    <th mat-header-cell *matHeaderCellDef>1 м. (≥2) ×3</th>
                    <td mat-cell *matCellDef="let row">{{ row.firstPlaceMulti }}</td>
                  </ng-container>

                  <ng-container matColumnDef="firstSolo">
                    <th mat-header-cell *matHeaderCellDef>1 м. (1) ×1,5</th>
                    <td mat-cell *matCellDef="let row">{{ row.firstPlaceSolo }}</td>
                  </ng-container>

                  <ng-container matColumnDef="second">
                    <th mat-header-cell *matHeaderCellDef>2 м. ×2</th>
                    <td mat-cell *matCellDef="let row">{{ row.secondPlace }}</td>
                  </ng-container>

                  <ng-container matColumnDef="third">
                    <th mat-header-cell *matHeaderCellDef>3 м. ×1</th>
                    <td mat-cell *matCellDef="let row">{{ row.thirdPlace }}</td>
                  </ng-container>

                  <ng-container matColumnDef="none">
                    <th mat-header-cell *matHeaderCellDef>Без м. ×0,5</th>
                    <td mat-cell *matCellDef="let row">{{ row.noPlace }}</td>
                  </ng-container>

                  <ng-container matColumnDef="competitions">
                    <th mat-header-cell *matHeaderCellDef>Змагань</th>
                    <td mat-cell *matCellDef="let row">{{ row.competitionsCount }}</td>
                  </ng-container>

                  <ng-container matColumnDef="points">
                    <th mat-header-cell *matHeaderCellDef>Разом балів</th>
                    <td mat-cell *matCellDef="let row">
                      <span class="points-pill">{{ formatPoints(row.totalPoints) }} б.</span>
                    </td>
                  </ng-container>

                  <tr mat-header-row *matHeaderRowDef="bestColumns"></tr>
                  <tr mat-row *matRowDef="let row; columns: bestColumns"></tr>
                </table>
              </div>
            }
          </div>
        </mat-tab>

        <mat-tab label="Підтвердження участі в рейтингу">
          <div class="tab-content">
            @if (!auth.canApproveSeasonRating()) {
              <div class="role-notice role-notice-warn">
                <mat-icon aria-hidden="true">lock</mat-icon>
                <span
                  >Підтверджувати або знімати спортсменів із рейтингу «Кращий спортсмен сезону» може
                  лише Головний адмін.</span
                >
              </div>
            } @else {
              <div class="role-notice">
                <mat-icon aria-hidden="true">verified_user</mat-icon>
                <span
                  >Увімкніть перемикач, щоб допустити спортсмена до участі у заліку «Кращий
                  спортсмен сезону {{ store.selectedSeason() }}».</span
                >
              </div>
            }

            @if (allSeasonCandidates().length === 0) {
              <div class="empty-state">
                <mat-icon aria-hidden="true">person_search</mat-icon>
                <span>Немає активних спортсменів для допуску до рейтингу сезону.</span>
              </div>
            } @else {
              <div class="table-wrapper">
                <table
                  mat-table
                  [dataSource]="allSeasonCandidates()"
                  class="data-table"
                  aria-label="Підтвердження участі в рейтингу сезону"
                >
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
                    <th mat-header-cell *matHeaderCellDef>Змагань / виступів</th>
                    <td mat-cell *matCellDef="let row">
                      {{ row.competitionsCount }} / {{ row.entriesCount }}
                    </td>
                  </ng-container>

                  <ng-container matColumnDef="points">
                    <th mat-header-cell *matHeaderCellDef>Поточні бали</th>
                    <td mat-cell *matCellDef="let row">
                      <span class="points-pill">{{ formatPoints(row.totalPoints) }} б.</span>
                    </td>
                  </ng-container>

                  <ng-container matColumnDef="approved">
                    <th mat-header-cell *matHeaderCellDef>Допуск до рейтингу сезону</th>
                    <td mat-cell *matCellDef="let row">
                      @if (auth.canApproveSeasonRating()) {
                        <mat-slide-toggle
                          [checked]="row.isApprovedForSeason"
                          [attr.aria-label]="'Допуск до рейтингу сезону: ' + row.athlete.fullName"
                          (change)="
                            toggleApproval(row.athlete.id, row.athlete.fullName, $event.checked)
                          "
                        >
                          {{ row.isApprovedForSeason ? 'Підтверджено' : 'Не підтверджено' }}
                        </mat-slide-toggle>
                      } @else {
                        <span
                          class="status-badge"
                          [class.status-approved]="row.isApprovedForSeason"
                          [class.status-pending]="!row.isApprovedForSeason"
                        >
                          {{ row.isApprovedForSeason ? 'Підтверджено' : 'Очікує адміна' }}
                        </span>
                      }
                    </td>
                  </ng-container>

                  <tr mat-header-row *matHeaderRowDef="approvalColumns"></tr>
                  <tr mat-row *matRowDef="let row; columns: approvalColumns"></tr>
                </table>
              </div>
            }
          </div>
        </mat-tab>
      </mat-tab-group>
    </div>
  `,
  styles: `
    .scoring-legend {
      padding: 16px 20px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .legend-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 700;
      color: var(--crm-navy);
    }

    .legend-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 10px;
    }

    .legend-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 12px;
      border-radius: 10px;
      border: 1px solid var(--crm-border);
      background: var(--crm-surface-alt);
      font-size: 0.84rem;
    }

    .legend-pts {
      font-weight: 800;
      font-size: 0.95rem;
      color: var(--crm-navy);
      white-space: nowrap;
    }

    .tab-content {
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .podium-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 14px;
    }

    .podium-card {
      padding: 16px;
      border-radius: 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .podium-1 {
      background: linear-gradient(180deg, #fffbeb 0%, #ffffff 100%);
      border-color: #f59e0b;
    }

    .podium-2 {
      background: linear-gradient(180deg, #f8fafc 0%, #ffffff 100%);
      border-color: #94a3b8;
    }

    .podium-3 {
      background: linear-gradient(180deg, #fff7ed 0%, #ffffff 100%);
      border-color: #ea580c;
    }

    .podium-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .podium-label {
      font-size: 0.78rem;
      font-weight: 700;
      color: var(--crm-text-muted);
      text-transform: uppercase;
    }

    .podium-name {
      font-size: 1.08rem;
      font-weight: 700;
      color: var(--crm-navy);
    }

    .podium-coach {
      font-size: 0.8rem;
      color: var(--crm-text-muted);
    }

    .podium-score {
      font-size: 1.35rem;
      font-weight: 800;
      color: var(--crm-navy);
      margin-top: 4px;
    }
  `,
})
export class SeasonBestComponent {
  private readonly snackBar = inject(MatSnackBar);

  protected readonly store = inject(CrmStoreService);
  protected readonly auth = inject(AuthService);
  protected readonly formatPoints = formatPoints;

  protected readonly bestColumns: readonly string[] = [
    'rank',
    'athlete',
    'belt',
    'firstMulti',
    'firstSolo',
    'second',
    'third',
    'none',
    'competitions',
    'points',
  ];

  protected readonly approvalColumns: readonly string[] = [
    'athlete',
    'belt',
    'competitions',
    'points',
    'approved',
  ];

  protected readonly seasonBestRows = computed(() =>
    computeSeasonBestRatings(
      this.store.athletes(),
      this.store.coaches(),
      this.store.competitions(),
      this.store.results(),
      this.store.seasonApprovals(),
      this.store.selectedSeason(),
    ),
  );

  protected readonly podiumRows = computed(() => this.seasonBestRows().slice(0, 3));

  protected readonly allSeasonCandidates = computed(() =>
    computeAthleteRatings(
      this.store.athletes().filter((athlete) => athlete.active),
      this.store.coaches(),
      this.store.competitions(),
      this.store.results(),
      this.store.seasonApprovals(),
      this.store.selectedSeason(),
    ),
  );

  protected toggleApproval(athleteId: string, athleteName: string, approved: boolean): void {
    void this.handleToggleApproval(athleteId, athleteName, approved);
  }

  private async handleToggleApproval(
    athleteId: string,
    athleteName: string,
    approved: boolean,
  ): Promise<void> {
    const res = await this.store.setSeasonRatingApproval(
      this.store.selectedSeason(),
      athleteId,
      approved,
    );
    const msg = approved
      ? `${athleteName} підтверджено для участі в рейтингу сезону.`
      : `${athleteName} знято з рейтингу сезону.`;
    this.snackBar.open(res.ok ? msg : (res.error ?? 'Помилка.'), 'OK', { duration: 3000 });
  }
}
