import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../core/services/auth.service';
import { CrmStoreService } from '../../core/services/crm-store.service';
import {
  computeCoachRatings,
  computeSeasonBestRatings,
  formatPoints,
  getCompetitionLevelLabel,
  getCompetitionStatusLabel,
} from '../../core/utils/scoring.util';
import { BeltBadgeComponent } from '../../shared/components/belt-badge/belt-badge.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';

@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    RouterLink,
    MatCardModule,
    MatChipsModule,
    MatButtonModule,
    MatIconModule,
    PageHeaderComponent,
    BeltBadgeComponent,
  ],
  template: `
    <div class="page-container">
      <app-page-header
        title="Огляд клубу «Сонсуквон»"
        [subtitle]="
          'Оперативний стан спортивного клубу Taekwondo ITF · Сезон ' + store.selectedSeason()
        "
      >
        @if (auth.canAccessModule('groups')) {
          <a mat-stroked-button routerLink="/groups">
            <mat-icon aria-hidden="true">group_work</mat-icon>
            Групи та присутність
          </a>
        }
        @if (auth.canAccessModule('applications')) {
          <a mat-stroked-button routerLink="/applications">
            <mat-icon aria-hidden="true">assignment</mat-icon>
            Заявки ({{ store.pendingApplicationsCount() }})
          </a>
        }
        @if (auth.canAccessModule('athletes')) {
          <a mat-flat-button routerLink="/athletes">
            <mat-icon aria-hidden="true">groups</mat-icon>
            База спортсменів
          </a>
        }
      </app-page-header>

      <section class="kpi-grid" aria-label="Ключові показники клубу">
        <mat-card class="kpi-card" appearance="outlined">
          <span class="kpi-label">
            <mat-icon aria-hidden="true">groups</mat-icon>
            Активні спортсмени
          </span>
          <span class="kpi-value">{{ activeAthletesCount() }}</span>
          <span class="kpi-sub">Усього в базі: {{ scopedAthletes().length }}</span>
        </mat-card>

        <mat-card class="kpi-card" appearance="outlined">
          <span class="kpi-label">
            <mat-icon aria-hidden="true">sports_martial_arts</mat-icon>
            Тренери
          </span>
          <span class="kpi-value">{{ store.activeCoaches().length }}</span>
          <span class="kpi-sub">Лідер сезону: {{ topCoachName() }}</span>
        </mat-card>

        <mat-card class="kpi-card" appearance="outlined">
          <span class="kpi-label">
            <mat-icon aria-hidden="true">event</mat-icon>
            Заплановані турніри
          </span>
          <span class="kpi-value">{{ upcomingCompetitions().length }}</span>
          <span class="kpi-sub"
            >Очікують розгляду заявок: {{ store.pendingApplicationsCount() }}</span
          >
        </mat-card>

        <mat-card class="kpi-card" appearance="outlined">
          <span class="kpi-label">
            <mat-icon aria-hidden="true">emoji_events</mat-icon>
            Кращий спортсмен сезону
          </span>
          <span class="kpi-value">{{ seasonLeaderPoints() }}</span>
          <span class="kpi-sub">{{ seasonLeaderName() }}</span>
        </mat-card>
      </section>

      <section class="dashboard-grid">
        <mat-card class="surface-card panel-card" appearance="outlined">
          <mat-card-header>
            <mat-card-title>Топ-3 «Кращий спортсмен сезону»</mat-card-title>
            <mat-card-subtitle
              >Підтверджені Головним адміном за сезон
              {{ store.selectedSeason() }}</mat-card-subtitle
            >
          </mat-card-header>
          <mat-card-content class="panel-body">
            @if (topSeasonBest().length === 0) {
              <div class="empty-state">
                <mat-icon aria-hidden="true">emoji_events</mat-icon>
                <span>Ще немає підтверджених учасників на цей сезон.</span>
              </div>
            } @else {
              <div class="list-stack">
                @for (row of topSeasonBest(); track row.athlete.id; let i = $index) {
                  <div class="summary-row">
                    <span class="rank-badge" [class]="'rank-badge rank-' + (i + 1)">{{
                      i + 1
                    }}</span>
                    <div class="summary-info">
                      <span class="cell-primary">{{ row.athlete.fullName }}</span>
                      <app-belt-badge [rank]="row.athlete.beltRank" [compact]="true" />
                    </div>
                    <span class="points-pill">{{ formatPoints(row.totalPoints) }} б.</span>
                  </div>
                }
              </div>
            }
          </mat-card-content>
          @if (auth.canAccessModule('season_best')) {
            <mat-card-actions align="end">
              <a mat-button routerLink="/season-best">
                {{
                  auth.canApproveSeasonRating()
                    ? 'Керувати підтвердженнями'
                    : 'Відкрити рейтинг сезону'
                }}
              </a>
            </mat-card-actions>
          }
        </mat-card>

        <mat-card class="surface-card panel-card" appearance="outlined">
          <mat-card-header>
            <mat-card-title>Найближчі змагання</mat-card-title>
            <mat-card-subtitle>Актуальний календар турнірів ITF</mat-card-subtitle>
          </mat-card-header>
          <mat-card-content class="panel-body">
            @if (upcomingCompetitions().length === 0) {
              <div class="empty-state">
                <mat-icon aria-hidden="true">event_busy</mat-icon>
                <span>Немає запланованих турнірів.</span>
              </div>
            } @else {
              <div class="list-stack">
                @for (comp of upcomingCompetitions(); track comp.id) {
                  <div class="comp-row">
                    <div class="summary-info">
                      <span class="cell-primary">{{ comp.name }}</span>
                      <span class="cell-secondary">
                        {{ comp.startDate | date: 'dd.MM.yyyy' }} · {{ comp.location }} ·
                        {{ levelLabel(comp.level) }}
                      </span>
                    </div>
                    <span class="status-badge" [class]="'status-badge status-' + comp.status">
                      {{ statusLabel(comp.status) }}
                    </span>
                  </div>
                }
              </div>
            }
          </mat-card-content>
          @if (auth.canAccessModule('competitions')) {
            <mat-card-actions align="end">
              <a mat-button routerLink="/competitions">Календар змагань</a>
            </mat-card-actions>
          }
        </mat-card>
      </section>

      <mat-card class="surface-card quick-rules" appearance="outlined">
        <h2 class="rules-title">Система нарахування балів у сезоні</h2>
        <mat-chip-set aria-label="Правила нарахування балів">
          <mat-chip>1 місце (≥2 спортсмени): 3 бали</mat-chip>
          <mat-chip>1 місце (1 спортсмен): 1,5 бали</mat-chip>
          <mat-chip>2 місце: 2 бали</mat-chip>
          <mat-chip>3 місце: 1 бал</mat-chip>
          <mat-chip>Без місця: 0,5 балів</mat-chip>
        </mat-chip-set>
      </mat-card>
    </div>
  `,
  styles: `
    .dashboard-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
      gap: 16px;
    }

    .panel-card {
      padding: 6px 4px 0;
    }

    .panel-body {
      padding-top: 12px;
    }

    .list-stack {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .summary-row,
    .comp-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 12px;
      border-radius: 10px;
      background: var(--crm-surface-alt);
    }

    .summary-info {
      display: flex;
      flex-direction: column;
      gap: 3px;
      flex: 1 1 auto;
      min-width: 0;
    }

    .quick-rules {
      padding: 16px 20px;
    }

    .rules-title {
      margin: 0 0 10px;
      font-size: 0.95rem;
      font-weight: 700;
      color: var(--crm-navy);
    }
  `,
})
export class DashboardComponent {
  protected readonly store = inject(CrmStoreService);
  protected readonly auth = inject(AuthService);

  protected readonly formatPoints = formatPoints;
  protected readonly levelLabel = getCompetitionLevelLabel;
  protected readonly statusLabel = getCompetitionStatusLabel;

  protected readonly scopedAthletes = computed(() => {
    const all = this.store.athletes();
    if (!this.auth.hasOwnDashboardScopeOnly()) {
      return all;
    }
    const coachId = this.auth.currentCoachId();
    return coachId ? all.filter((athlete) => athlete.coachId === coachId) : [];
  });

  protected readonly activeAthletesCount = computed(
    () => this.scopedAthletes().filter((athlete) => athlete.active).length,
  );

  protected readonly upcomingCompetitions = computed(() =>
    this.store
      .competitions()
      .filter((comp) => comp.status !== 'completed')
      .sort((a, b) => a.startDate.localeCompare(b.startDate)),
  );

  protected readonly topSeasonBest = computed(() =>
    computeSeasonBestRatings(
      this.store.athletes(),
      this.store.coaches(),
      this.store.competitions(),
      this.store.results(),
      this.store.seasonApprovals(),
      this.store.selectedSeason(),
    ).slice(0, 3),
  );

  protected readonly seasonLeaderName = computed(() => {
    const first = this.topSeasonBest()[0];
    return first ? first.athlete.fullName : 'Не підтверджено';
  });

  protected readonly seasonLeaderPoints = computed(() => {
    const first = this.topSeasonBest()[0];
    return first ? `${formatPoints(first.totalPoints)} б.` : '—';
  });

  protected readonly topCoachName = computed(() => {
    const rows = computeCoachRatings(
      this.store.coaches(),
      this.store.athletes(),
      this.store.competitions(),
      this.store.results(),
      this.store.selectedSeason(),
    );
    return rows[0] ? rows[0].coach.fullName : '—';
  });
}
