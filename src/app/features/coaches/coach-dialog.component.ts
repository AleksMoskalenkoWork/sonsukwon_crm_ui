import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';

import { BELT_DEFINITIONS, BeltRank } from '../../core/models/belt.model';
import { Coach } from '../../core/models/crm.models';
import { CoachPayload } from '../../core/services/coaches.service';

export interface CoachDialogData {
  readonly coach: Coach | null;
}

@Component({
  selector: 'app-coach-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatButtonModule,
  ],
  template: `
    <h2 mat-dialog-title>{{ data.coach ? 'Редагування профілю тренера' : 'Новий тренер' }}</h2>
    <mat-dialog-content>
      <form [formGroup]="form" class="dialog-form" (ngSubmit)="save()">
        <mat-form-field appearance="outline" class="full-width">
          <mat-label>ПІБ тренера</mat-label>
          <input matInput formControlName="fullName" placeholder="Іван Іванов" />
          @if (form.controls.fullName.hasError('required')) {
            <mat-error>Вкажіть ПІБ тренера</mat-error>
          } @else if (form.controls.fullName.hasError('minlength')) {
            <mat-error>Щонайменше 2 символи</mat-error>
          }
        </mat-form-field>

        <div class="form-row-2">
          <mat-form-field appearance="outline">
            <mat-label>Пояс (Дан / Куп)</mat-label>
            <mat-select formControlName="beltRank">
              @for (belt of belts; track belt.rank) {
                <mat-option [value]="belt.rank">{{ belt.label }} — {{ belt.colorName }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Стаж (років)</mat-label>
            <input matInput type="number" min="0" max="60" formControlName="experienceYears" />
            @if (
              form.controls.experienceYears.hasError('min') ||
              form.controls.experienceYears.hasError('max')
            ) {
              <mat-error>Від 0 до 60 років</mat-error>
            }
          </mat-form-field>
        </div>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Спеціалізація</mat-label>
          <input
            matInput
            formControlName="specialization"
            placeholder="Спаринг, туль, дитячі групи..."
          />
        </mat-form-field>

        <div class="form-row-2">
          <mat-form-field appearance="outline">
            <mat-label>Зал / філія</mat-label>
            <input matInput formControlName="gymLocation" />
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Телефон</mat-label>
            <input matInput formControlName="phone" placeholder="+380..." />
          </mat-form-field>
        </div>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Опис про тренера</mat-label>
          <textarea matInput rows="4" formControlName="bio"></textarea>
        </mat-form-field>

        <mat-slide-toggle formControlName="active">Активний тренер</mat-slide-toggle>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>Скасувати</button>
      <button mat-flat-button type="button" [disabled]="form.invalid" (click)="save()">
        Зберегти
      </button>
    </mat-dialog-actions>
  `,
})
export class CoachDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialogRef = inject(MatDialogRef<CoachDialogComponent, CoachPayload>);

  protected readonly data = inject<CoachDialogData>(MAT_DIALOG_DATA);
  protected readonly belts = BELT_DEFINITIONS;

  protected readonly form = this.fb.group({
    fullName: [this.data.coach?.fullName ?? '', [Validators.required, Validators.minLength(2)]],
    beltRank: this.fb.control<BeltRank>(this.data.coach?.beltRank ?? '1_dan', [
      Validators.required,
    ]),
    experienceYears: [
      this.data.coach?.experienceYears ?? 0,
      [Validators.required, Validators.min(0), Validators.max(60)],
    ],
    specialization: [this.data.coach?.specialization ?? ''],
    gymLocation: [this.data.coach?.gymLocation ?? ''],
    phone: [this.data.coach?.phone ?? ''],
    bio: [this.data.coach?.bio ?? ''],
    active: [this.data.coach?.active ?? true],
  });

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    this.dialogRef.close({
      fullName: raw.fullName.trim(),
      beltRank: raw.beltRank,
      experienceYears: Number(raw.experienceYears),
      specialization: raw.specialization.trim(),
      gymLocation: raw.gymLocation.trim(),
      phone: raw.phone.trim(),
      bio: raw.bio.trim(),
      active: raw.active,
    });
  }
}
