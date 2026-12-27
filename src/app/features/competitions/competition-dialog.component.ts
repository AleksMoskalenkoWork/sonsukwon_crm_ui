import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import { Competition, CompetitionLevel, CompetitionStatus } from '../../core/models/crm.models';
import { CompetitionPayload, CrmStoreService } from '../../core/services/crm-store.service';

export interface CompetitionDialogData {
  readonly competition: Competition | null;
}

@Component({
  selector: 'app-competition-dialog',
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
    <h2 mat-dialog-title>{{ data.competition ? 'Редагувати змагання' : 'Нове змагання' }}</h2>
    <mat-dialog-content>
      <form [formGroup]="form" class="dialog-form" (ngSubmit)="save()">
        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Назва турніру</mat-label>
          <input matInput formControlName="name" />
        </mat-form-field>

        <div class="form-row-2">
          <mat-form-field appearance="outline">
            <mat-label>Сезон</mat-label>
            <input matInput formControlName="season" placeholder="2026–2027" />
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Рівень</mat-label>
            <mat-select formControlName="level">
              <mat-option value="club">Клубний</mat-option>
              <mat-option value="regional">Обласний</mat-option>
              <mat-option value="national">Всеукраїнський</mat-option>
              <mat-option value="international">Міжнародний</mat-option>
            </mat-select>
          </mat-form-field>
        </div>

        <div class="form-row-2">
          <mat-form-field appearance="outline">
            <mat-label>Дата початку</mat-label>
            <input matInput type="date" formControlName="startDate" />
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Дата завершення</mat-label>
            <input matInput type="date" formControlName="endDate" />
          </mat-form-field>
        </div>

        <div class="form-row-2">
          <mat-form-field appearance="outline">
            <mat-label>Дедлайн заявок</mat-label>
            <input matInput type="date" formControlName="registrationDeadline" />
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Статус</mat-label>
            <mat-select formControlName="status">
              <mat-option value="upcoming">Заплановано</mat-option>
              <mat-option value="registration_open">Відкрита реєстрація</mat-option>
              <mat-option value="completed">Завершено</mat-option>
            </mat-select>
          </mat-form-field>
        </div>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Місце проведення</mat-label>
          <input matInput formControlName="location" />
        </mat-form-field>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Опис</mat-label>
          <textarea matInput rows="3" formControlName="description"></textarea>
        </mat-form-field>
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
export class CompetitionDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly store = inject(CrmStoreService);
  private readonly dialogRef = inject(MatDialogRef<CompetitionDialogComponent, CompetitionPayload>);

  protected readonly data = inject<CompetitionDialogData>(MAT_DIALOG_DATA);

  protected readonly form = this.fb.group({
    name: [this.data.competition?.name ?? '', [Validators.required]],
    season: [this.data.competition?.season ?? this.store.selectedSeason(), [Validators.required]],
    level: this.fb.control<CompetitionLevel>(this.data.competition?.level ?? 'regional', [
      Validators.required,
    ]),
    startDate: [this.data.competition?.startDate ?? '2027-02-14', [Validators.required]],
    endDate: [this.data.competition?.endDate ?? '2027-02-14', [Validators.required]],
    registrationDeadline: [
      this.data.competition?.registrationDeadline ?? '2027-02-07',
      [Validators.required],
    ],
    status: this.fb.control<CompetitionStatus>(this.data.competition?.status ?? 'upcoming', [
      Validators.required,
    ]),
    location: [this.data.competition?.location ?? '', [Validators.required]],
    description: [this.data.competition?.description ?? ''],
  });

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.dialogRef.close(this.form.getRawValue());
  }
}
