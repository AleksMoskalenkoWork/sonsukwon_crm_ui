import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import { AttestationStatus } from '../../core/models/crm.models';
import { AttestationSessionPayload } from '../../core/services/crm-store.service';

@Component({
  selector: 'app-attestation-session-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
  ],
  template: `
    <h2 mat-dialog-title>Нова сесія атестації</h2>
    <mat-dialog-content>
      <form [formGroup]="form" class="dialog-form" (ngSubmit)="save()">
        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Назва атестації</mat-label>
          <input matInput formControlName="title" placeholder="Весняна атестація (10–1 куп)" />
        </mat-form-field>

        <div class="form-row-2">
          <mat-form-field appearance="outline">
            <mat-label>Дата</mat-label>
            <input matInput type="date" formControlName="date" />
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Статус</mat-label>
            <mat-select formControlName="status">
              <mat-option value="scheduled">Запланована</mat-option>
              <mat-option value="completed">Завершена</mat-option>
            </mat-select>
          </mat-form-field>
        </div>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Місце проведення</mat-label>
          <input matInput formControlName="location" />
        </mat-form-field>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Екзаменатор</mat-label>
          <input matInput formControlName="examiner" />
        </mat-form-field>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>Скасувати</button>
      <button mat-flat-button type="button" [disabled]="form.invalid" (click)="save()">
        Створити сесію
      </button>
    </mat-dialog-actions>
  `,
})
export class AttestationSessionDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialogRef = inject(
    MatDialogRef<AttestationSessionDialogComponent, AttestationSessionPayload>,
  );

  protected readonly form = this.fb.group({
    title: ['', [Validators.required]],
    date: ['2027-04-25', [Validators.required]],
    location: ['м. Київ, Зал «Центр»', [Validators.required]],
    examiner: ['Олександр Москаленко (V Дан)', [Validators.required]],
    status: this.fb.control<AttestationStatus>('scheduled', [Validators.required]),
  });

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.dialogRef.close(this.form.getRawValue());
  }
}
