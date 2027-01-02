import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';

import {
  AttestationCandidate,
  AttestationOutcome,
  AttestationSession,
} from '../../core/models/crm.models';
import { AuthService } from '../../core/services/auth.service';
import { AttestationSessionPayload, CrmStoreService } from '../../core/services/crm-store.service';
import {
  getAttestationOutcomeLabel,
  getAttestationStatusLabel,
} from '../../core/utils/scoring.util';
import { BeltBadgeComponent } from '../../shared/components/belt-badge/belt-badge.component';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import {
  AttestationCandidateDialogComponent,
  CandidateDialogData,
  CandidateDialogResult,
} from './attestation-candidate-dialog.component';
import { AttestationSessionDialogComponent } from './attestation-session-dialog.component';

@Component({
  selector: 'app-attestations',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    MatCardModule,
    MatTableModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    PageHeaderComponent,
    BeltBadgeComponent,
  ],
  template: `
    <div class="page-container">
      <app-page-header
        title="Атестація на пояси"
        subtitle="Сесії атестацій, кандидати та автоматичне підвищення поясу після підтвердження Головним адміном"
      >
        @if (auth.canManageAttestationSessions()) {
          <button mat-flat-button type="button" (click)="openNewSession()">
            <mat-icon aria-hidden="true">add</mat-icon>
            Нова атестація
          </button>
        }
      </app-page-header>

      @if (!auth.isHeadAdmin()) {
        <div class="role-notice role-notice-warn">
          <mat-icon aria-hidden="true">lock</mat-icon>
          <span
            >Тренери можуть додавати своїх спортсменів у список кандидатів, але фіксувати результат
            та підвищувати пояс може лише Головний адмін.</span
          >
        </div>
      }

      <div class="sessions-stack">
        @if (sortedSessions().length === 0) {
          <div class="surface-card empty-state">
            <mat-icon aria-hidden="true">workspace_premium</mat-icon>
            <span>Сесій атестації ще не створено.</span>
            @if (auth.canManageAttestationSessions()) {
              <button mat-flat-button type="button" (click)="openNewSession()">
                <mat-icon aria-hidden="true">add</mat-icon>
                Нова атестація
              </button>
            }
          </div>
        }
        @for (session of sortedSessions(); track session.id) {
          <mat-card class="surface-card session-card" appearance="outlined">
            <mat-card-header class="session-header">
              <div class="session-title-wrap">
                <mat-card-title>{{ session.title }}</mat-card-title>
                <mat-card-subtitle>
                  {{ session.date | date: 'dd.MM.yyyy' }} · {{ session.location }} · Екзаменатор:
                  {{ session.examiner }}
                </mat-card-subtitle>
              </div>
              <div class="session-header-right">
                <span class="status-badge" [class]="'status-badge status-' + session.status">
                  {{ sessionStatusLabel(session.status) }}
                </span>
                @if (session.status === 'scheduled' && auth.canAddAttestationCandidate()) {
                  <button mat-stroked-button type="button" (click)="openAddCandidate(session.id)">
                    <mat-icon aria-hidden="true">person_add</mat-icon>
                    Додати кандидата
                  </button>
                }
                @if (auth.canManageAttestationSessions()) {
                  <button mat-button type="button" (click)="toggleSessionStatus(session)">
                    {{ session.status === 'scheduled' ? 'Завершити' : 'Відновити' }}
                  </button>
                }
              </div>
            </mat-card-header>

            <mat-card-content class="session-body">
              @if (candidatesFor(session.id).length === 0) {
                <div class="empty-state">
                  <mat-icon aria-hidden="true">workspace_premium</mat-icon>
                  <span>Кандидатів ще не додано.</span>
                </div>
              } @else {
                <div class="table-wrapper">
                  <table
                    mat-table
                    [dataSource]="candidatesFor(session.id)"
                    class="data-table"
                    [attr.aria-label]="'Кандидати: ' + session.title"
                  >
                    <ng-container matColumnDef="athlete">
                      <th mat-header-cell *matHeaderCellDef>Спортсмен</th>
                      <td mat-cell *matCellDef="let cand">
                        <div class="cell-primary">{{ athleteName(cand.athleteId) }}</div>
                        @if (cand.notes) {
                          <div class="cell-secondary">{{ cand.notes }}</div>
                        }
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="transition">
                      <th mat-header-cell *matHeaderCellDef>Підвищення поясу</th>
                      <td mat-cell *matCellDef="let cand">
                        <div class="belt-transition">
                          <app-belt-badge [rank]="cand.currentBelt" [compact]="true" />
                          <mat-icon class="arrow-icon" aria-hidden="true">arrow_forward</mat-icon>
                          <app-belt-badge [rank]="cand.targetBelt" [compact]="true" />
                        </div>
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="outcome">
                      <th mat-header-cell *matHeaderCellDef>Результат</th>
                      <td mat-cell *matCellDef="let cand">
                        <span class="status-badge" [class]="'status-badge status-' + cand.outcome">
                          {{ outcomeLabel(cand.outcome) }}
                        </span>
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="actions">
                      <th mat-header-cell *matHeaderCellDef>Рішення</th>
                      <td mat-cell *matCellDef="let cand">
                        <div class="actions-cell">
                          @if (auth.canEvaluateAttestation()) {
                            <button
                              mat-icon-button
                              type="button"
                              (click)="setOutcome(cand, 'passed')"
                              matTooltip="Склав(ла) — автоматично підвищити пояс"
                              [attr.aria-label]="'Позначити склав: ' + athleteName(cand.athleteId)"
                            >
                              <mat-icon aria-hidden="true">check_circle</mat-icon>
                            </button>
                            <button
                              mat-icon-button
                              type="button"
                              (click)="setOutcome(cand, 'failed')"
                              matTooltip="Не склав(ла)"
                              [attr.aria-label]="
                                'Позначити не склав: ' + athleteName(cand.athleteId)
                              "
                            >
                              <mat-icon aria-hidden="true">cancel</mat-icon>
                            </button>
                          }
                          @if (canRemove(cand)) {
                            <button
                              mat-icon-button
                              type="button"
                              (click)="removeCandidate(cand)"
                              matTooltip="Видалити з атестації"
                              [attr.aria-label]="
                                'Видалити кандидата: ' + athleteName(cand.athleteId)
                              "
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
            </mat-card-content>
          </mat-card>
        }
      </div>
    </div>
  `,
  styles: `
    .sessions-stack {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .session-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--crm-border);
    }

    .session-title-wrap {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .session-header-right {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .session-body {
      padding-top: 8px;
    }

    .belt-transition {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    .arrow-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
      color: var(--crm-text-muted);
    }
  `,
})
export class AttestationsComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly store = inject(CrmStoreService);
  protected readonly auth = inject(AuthService);
  protected readonly sessionStatusLabel = getAttestationStatusLabel;
  protected readonly outcomeLabel = getAttestationOutcomeLabel;
  protected readonly displayedColumns: readonly string[] = [
    'athlete',
    'transition',
    'outcome',
    'actions',
  ];

  protected readonly sortedSessions = computed(() =>
    [...this.store.attestationSessions()].sort((a, b) => b.date.localeCompare(a.date)),
  );

  protected candidatesFor(sessionId: string): readonly AttestationCandidate[] {
    return this.store
      .attestationCandidates()
      .filter(
        (cand) =>
          cand.sessionId === sessionId &&
          this.auth.canViewAttestationCandidate(this.store.getAthleteById(cand.athleteId)),
      );
  }

  protected athleteName(athleteId: string): string {
    return this.store.getAthleteById(athleteId)?.fullName ?? 'Невідомо';
  }

  protected canRemove(cand: AttestationCandidate): boolean {
    return this.auth.canRemoveAttestationCandidate(cand, this.store.getAthleteById(cand.athleteId));
  }

  protected openNewSession(): void {
    const ref = this.dialog.open<
      AttestationSessionDialogComponent,
      undefined,
      AttestationSessionPayload
    >(AttestationSessionDialogComponent, { maxWidth: '540px' });
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((payload) => {
        if (!payload) {
          return;
        }
        void this.handleNewSession(payload);
      });
  }

  protected openAddCandidate(sessionId: string): void {
    const ref = this.dialog.open<
      AttestationCandidateDialogComponent,
      CandidateDialogData,
      CandidateDialogResult
    >(AttestationCandidateDialogComponent, { data: { sessionId }, maxWidth: '560px' });
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((payload) => {
        if (!payload) {
          return;
        }
        void this.handleAddCandidate(sessionId, payload.athleteId, payload.notes);
      });
  }

  protected setOutcome(cand: AttestationCandidate, outcome: AttestationOutcome): void {
    void this.handleSetOutcome(cand.id, outcome);
  }

  protected removeCandidate(cand: AttestationCandidate): void {
    const ref = this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(
      ConfirmDialogComponent,
      {
        data: {
          title: 'Видалити кандидата?',
          message: `Видалити спортсмена «${this.athleteName(cand.athleteId)}» зі списку кандидатів на атестацію?`,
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
        void this.handleRemoveCandidate(cand.id);
      });
  }

  protected toggleSessionStatus(session: AttestationSession): void {
    const next = session.status === 'scheduled' ? 'completed' : 'scheduled';
    void this.handleToggleSessionStatus(session.id, next);
  }

  private async handleNewSession(payload: AttestationSessionPayload): Promise<void> {
    const res = await this.store.addAttestationSession(payload);
    this.snackBar.open(res.ok ? 'Сесію атестації створено.' : (res.error ?? 'Помилка.'), 'OK', {
      duration: 3000,
    });
  }

  private async handleAddCandidate(
    sessionId: string,
    athleteId: string,
    notes: string,
  ): Promise<void> {
    const res = await this.store.addAttestationCandidate(sessionId, athleteId, notes);
    this.snackBar.open(res.ok ? 'Кандидата додано.' : (res.error ?? 'Помилка.'), 'OK', {
      duration: 3000,
    });
  }

  private async handleSetOutcome(candidateId: string, outcome: AttestationOutcome): Promise<void> {
    const res = await this.store.setAttestationOutcome(candidateId, outcome);
    const msg =
      outcome === 'passed'
        ? 'Атестацію складено! Пояс спортсмена автоматично підвищено.'
        : 'Результат атестації оновлено.';
    this.snackBar.open(res.ok ? msg : (res.error ?? 'Помилка.'), 'OK', { duration: 3500 });
  }

  private async handleRemoveCandidate(candidateId: string): Promise<void> {
    const res = await this.store.removeAttestationCandidate(candidateId);
    this.snackBar.open(res.ok ? 'Кандидата видалено.' : (res.error ?? 'Помилка.'), 'OK', {
      duration: 2800,
    });
  }

  private async handleToggleSessionStatus(
    sessionId: string,
    next: AttestationSession['status'],
  ): Promise<void> {
    const res = await this.store.updateAttestationSessionStatus(sessionId, next);
    this.snackBar.open(
      res.ok ? `Статус атестації: ${getAttestationStatusLabel(next)}.` : (res.error ?? 'Помилка.'),
      'OK',
      { duration: 2800 },
    );
  }
}
