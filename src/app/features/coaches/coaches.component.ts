import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTabsModule } from '@angular/material/tabs';

import { Coach } from '../../core/models/crm.models';
import { AuthService } from '../../core/services/auth.service';
import { CoachPayload, CrmStoreService } from '../../core/services/crm-store.service';
import { computeCoachRatings, formatPoints } from '../../core/utils/scoring.util';
import { BeltBadgeComponent } from '../../shared/components/belt-badge/belt-badge.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { CoachDialogComponent, CoachDialogData } from './coach-dialog.component';

@Component({
  selector: 'app-coaches',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatTabsModule,
    MatCardModule,
    MatTableModule,
    MatButtonModule,
    MatIconModule,
    PageHeaderComponent,
    BeltBadgeComponent,
  ],
  template: `
    <div class="page-container">
      <app-page-header
        title="Тренери клубу"
        [subtitle]="'Опис кожного тренера та рейтинг за сумою балів спортсменів · Сезон ' + store.selectedSeason()"
      >
        @if (auth.canManageCoaches()) {
          <button mat-flat-button type="button" (click)="openCreateDialog()">
            <mat-icon aria-hidden="true">person_add</mat-icon>
            Додати тренера
          </button>
        }
      </app-page-header>

      <mat-tab-group class="surface-card tabs-shell" animationDuration="150ms">
        <mat-tab label="Рейтинг тренерів">
          <div class="tab-content">
            <div class="role-notice">
              <mat-icon aria-hidden="true">info</mat-icon>
              <span>
                Рейтинг формується як сума турнірних балів усіх спортсменів тренера за обраний сезон (3 / 1,5 / 2 / 1 / 0,5).
              </span>
            </div>

            <div class="table-wrapper">
              <table
                mat-table
                [dataSource]="coachRatings()"
                class="data-table"
                aria-label="Рейтинг тренерів"
              >
                <ng-container matColumnDef="rank">
                  <th mat-header-cell *matHeaderCellDef>#</th>
                  <td mat-cell *matCellDef="let row; let i = index">
                    <span class="rank-badge" [class]="'rank-badge rank-' + (i + 1)">{{ i + 1 }}</span>
                  </td>
                </ng-container>

                <ng-container matColumnDef="coach">
                  <th mat-header-cell *matHeaderCellDef>Тренер</th>
                  <td mat-cell *matCellDef="let row">
                    <div class="cell-primary">{{ row.coach.fullName }}</div>
                    <app-belt-badge [rank]="row.coach.beltRank" [compact]="true" />
                  </td>
                </ng-container>

                <ng-container matColumnDef="athletes">
                  <th mat-header-cell *matHeaderCellDef>Спортсмени</th>
                  <td mat-cell *matCellDef="let row">
                    <strong>{{ row.activeAthletesCount }}</strong> активних / {{ row.totalAthletesCount }} всього
                  </td>
                </ng-container>

                <ng-container matColumnDef="medals">
                  <th mat-header-cell *matHeaderCellDef>Медалі (1≥2 / 1(1) / 2 / 3 / б.м.)</th>
                  <td mat-cell *matCellDef="let row">
                    {{ row.firstPlaceMulti }} / {{ row.firstPlaceSolo }} / {{ row.secondPlace }} / {{ row.thirdPlace }} / {{ row.noPlace }}
                  </td>
                </ng-container>

                <ng-container matColumnDef="entries">
                  <th mat-header-cell *matHeaderCellDef>Виступів</th>
                  <td mat-cell *matCellDef="let row">{{ row.totalEntries }}</td>
                </ng-container>

                <ng-container matColumnDef="points">
                  <th mat-header-cell *matHeaderCellDef>Бали сезону</th>
                  <td mat-cell *matCellDef="let row">
                    <span class="points-pill">{{ formatPoints(row.totalPoints) }} б.</span>
                  </td>
                </ng-container>

                <tr mat-header-row *matHeaderRowDef="ratingColumns"></tr>
                <tr mat-row *matRowDef="let row; columns: ratingColumns"></tr>
              </table>
            </div>
          </div>
        </mat-tab>

        <mat-tab label="Профілі та опис тренерів">
          <div class="tab-content coaches-grid">
            @for (row of coachRatings(); track row.coach.id; let i = $index) {
              <mat-card class="coach-card" appearance="outlined">
                <mat-card-header>
                  <div class="coach-avatar" mat-card-avatar aria-hidden="true">
                    {{ getInitials(row.coach.fullName) }}
                  </div>
                  <mat-card-title>{{ row.coach.fullName }}</mat-card-title>
                  <mat-card-subtitle>{{ row.coach.specialization }}</mat-card-subtitle>
                </mat-card-header>

                <mat-card-content class="coach-body">
                  <div class="coach-belt-line">
                    <app-belt-badge [rank]="row.coach.beltRank" />
                    <span class="rank-pill">#{{ i + 1 }} у рейтингу · {{ formatPoints(row.totalPoints) }} б.</span>
                  </div>

                  <p class="coach-bio">{{ row.coach.bio }}</p>

                  <div class="coach-meta">
                    <div class="meta-item">
                      <mat-icon aria-hidden="true">history_edu</mat-icon>
                      <span>Стаж: {{ row.coach.experienceYears }} р.</span>
                    </div>
                    <div class="meta-item">
                      <mat-icon aria-hidden="true">location_on</mat-icon>
                      <span>{{ row.coach.gymLocation }}</span>
                    </div>
                    <div class="meta-item">
                      <mat-icon aria-hidden="true">call</mat-icon>
                      <span>{{ row.coach.phone }}</span>
                    </div>
                    <div class="meta-item">
                      <mat-icon aria-hidden="true">groups</mat-icon>
                      <span>Учнів: {{ row.activeAthletesCount }} активних ({{ row.totalAthletesCount }} всього)</span>
                    </div>
                  </div>
                </mat-card-content>

                @if (auth.canManageCoaches()) {
                  <mat-card-actions align="end">
                    <button mat-button type="button" (click)="openEditDialog(row.coach)">
                      <mat-icon aria-hidden="true">edit</mat-icon>
                      Редагувати опис
                    </button>
                  </mat-card-actions>
                }
              </mat-card>
            }
          </div>
        </mat-tab>
      </mat-tab-group>
    </div>
  `,
  styles: `
    .tab-content {
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .coaches-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(330px, 1fr));
      gap: 16px;
    }

    .coach-card {
      border-radius: 12px;
    }

    .coach-avatar {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: var(--crm-navy);
      color: #ffffff;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 0.95rem;
    }

    .coach-body {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding-top: 10px;
    }

    .coach-belt-line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .rank-pill {
      font-size: 0.78rem;
      font-weight: 600;
      padding: 3px 10px;
      border-radius: 999px;
      background: #e8eef8;
      color: var(--crm-navy);
    }

    .coach-bio {
      margin: 0;
      font-size: 0.88rem;
      line-height: 1.5;
      color: var(--crm-text);
    }

    .coach-meta {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding-top: 6px;
      border-top: 1px solid var(--crm-border);
    }

    .meta-item {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.82rem;
      color: var(--crm-text-muted);
    }

    .meta-item mat-icon {
      font-size: 17px;
      width: 17px;
      height: 17px;
    }
  `,
})
export class CoachesComponent {
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly store = inject(CrmStoreService);
  protected readonly auth = inject(AuthService);
  protected readonly formatPoints = formatPoints;
  protected readonly ratingColumns: readonly string[] = ['rank', 'coach', 'athletes', 'medals', 'entries', 'points'];

  protected readonly coachRatings = computed(() =>
    computeCoachRatings(
      this.store.coaches(),
      this.store.athletes(),
      this.store.competitions(),
      this.store.results(),
      this.store.selectedSeason(),
    ),
  );

  protected getInitials(fullName: string): string {
    return fullName
      .split(' ')
      .slice(0, 2)
      .map((part) => part[0] ?? '')
      .join('')
      .toUpperCase();
  }

  protected openCreateDialog(): void {
    const ref = this.dialog.open<CoachDialogComponent, CoachDialogData, CoachPayload>(
      CoachDialogComponent,
      { data: { coach: null }, maxWidth: '580px' },
    );
    ref.afterClosed().subscribe((payload) => {
      if (!payload) {
        return;
      }
      const res = this.store.addCoach(payload);
      this.snackBar.open(res.ok ? 'Тренера додано.' : (res.error ?? 'Помилка.'), 'OK', {
        duration: 3000,
      });
    });
  }

  protected openEditDialog(coach: Coach): void {
    const ref = this.dialog.open<CoachDialogComponent, CoachDialogData, CoachPayload>(
      CoachDialogComponent,
      { data: { coach }, maxWidth: '580px' },
    );
    ref.afterClosed().subscribe((payload) => {
      if (!payload) {
        return;
      }
      const res = this.store.updateCoach(coach.id, payload);
      this.snackBar.open(res.ok ? 'Профіль тренера оновлено.' : (res.error ?? 'Помилка.'), 'OK', {
        duration: 3000,
      });
    });
  }
}
