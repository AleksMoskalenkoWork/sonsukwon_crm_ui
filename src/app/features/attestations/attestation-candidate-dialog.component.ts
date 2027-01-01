import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import { getBeltDisplayText, getNextBeltRank } from '../../core/models/belt.model';
import { AuthService } from '../../core/services/auth.service';
import { CrmStoreService } from '../../core/services/crm-store.service';

export interface CandidateDialogData {
  readonly sessionId: string;
}

export interface CandidateDialogResult {
  readonly athleteId: string;
  readonly notes: string;
}

@Component({
  selector: 'app-attestation-candidate-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
  ],
  template: `
    <h2 mat-dialog-title>Додати кандидата на атестацію</h2>
    <mat-dialog-content>
      <form [formGroup]="form" class="dialog-form" (ngSubmit)="save()">
        @if (!auth.isHeadAdmin()) {
          <div class="role-notice">
            <mat-icon aria-hidden="true">info</mat-icon>
            <span
              >Ви можете подати на атестацію власних активних спортсменів. Підтвердження складання
              та зміну поясу виконує Головний адмін.</span
            >
          </div>
        }

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Спортсмен</mat-label>
          <mat-select formControlName="athleteId">
            @for (athlete of eligibleAthletes(); track athlete.id) {
              <mat-option [value]="athlete.id">
                {{ athlete.fullName }} — {{ describeUpgrade(athlete.beltRank) }}
              </mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Примітка</mat-label>
          <textarea
            matInput
            rows="2"
            formControlName="notes"
            placeholder="Готовність по туль, спарингу, теорії"
          ></textarea>
        </mat-form-field>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>Скасувати</button>
      <button
        mat-flat-button
        type="button"
        [disabled]="form.invalid || eligibleAthletes().length === 0"
        (click)="save()"
      >
        Додати
      </button>
    </mat-dialog-actions>
  `,
})
export class AttestationCandidateDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialogRef = inject(
    MatDialogRef<AttestationCandidateDialogComponent, CandidateDialogResult>,
  );

  protected readonly data = inject<CandidateDialogData>(MAT_DIALOG_DATA);
  protected readonly store = inject(CrmStoreService);
  protected readonly auth = inject(AuthService);

  private readonly alreadyAddedIds = computed(
    () =>
      new Set(
        this.store
          .attestationCandidates()
          .filter((cand) => cand.sessionId === this.data.sessionId)
          .map((cand) => cand.athleteId),
      ),
  );

  protected readonly eligibleAthletes = computed(() =>
    this.store
      .athletes()
      .filter(
        (athlete) =>
          athlete.active &&
          this.auth.canAddAttestationCandidateFor(athlete) &&
          !this.alreadyAddedIds().has(athlete.id) &&
          getNextBeltRank(athlete.beltRank) !== null,
      )
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'uk')),
  );

  protected readonly form = this.fb.group({
    athleteId: [this.eligibleAthletes()[0]?.id ?? '', [Validators.required]],
    notes: [''],
  });

  protected describeUpgrade(currentBelt: Parameters<typeof getNextBeltRank>[0]): string {
    const next = getNextBeltRank(currentBelt);
    if (!next) {
      return getBeltDisplayText(currentBelt);
    }
    return `${getBeltDisplayText(currentBelt)} → ${getBeltDisplayText(next)}`;
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.dialogRef.close(this.form.getRawValue());
  }
}
