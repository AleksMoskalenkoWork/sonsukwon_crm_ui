import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import { Competition, CompetitionLevel, CompetitionStatus } from '../../core/models/crm.models';
import { CompetitionPayload, CrmStoreService } from '../../core/services/crm-store.service';

export interface CompetitionDialogData {
  readonly competition: Competition | null;
}

const competitionDatesValidator: ValidatorFn = (
  control: AbstractControl,
): ValidationErrors | null => {
  const startCtrl = control.get('startDate');
  const endCtrl = control.get('endDate');
  const deadlineCtrl = control.get('registrationDeadline');
  const start = typeof startCtrl?.value === 'string' ? startCtrl.value : '';
  const end = typeof endCtrl?.value === 'string' ? endCtrl.value : '';
  const deadline = typeof deadlineCtrl?.value === 'string' ? deadlineCtrl.value : '';
  if (!start) {
    return null;
  }
  const errors: Record<string, true> = {};
  if (end && end < start) {
    errors['endBeforeStart'] = true;
  }
  if (deadline && deadline > start) {
    errors['deadlineAfterStart'] = true;
  }
  return Object.keys(errors).length > 0 ? errors : null;
};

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
    MatIconModule,
  ],
  template: `
    <h2 mat-dialog-title>{{ data.competition ? 'Редагувати змагання' : 'Нове змагання' }}</h2>
    <mat-dialog-content>
      <form [formGroup]="form" class="dialog-form" (ngSubmit)="save()">
        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Назва турніру</mat-label>
          <input matInput formControlName="name" />
          @if (form.controls.name.hasError('required')) {
            <mat-error>Вкажіть назву турніру</mat-error>
          } @else if (form.controls.name.hasError('minlength')) {
            <mat-error>Щонайменше 2 символи</mat-error>
          }
        </mat-form-field>

        <div class="form-row-2">
          <mat-form-field appearance="outline">
            <mat-label>Сезон</mat-label>
            <input matInput formControlName="season" placeholder="2026–2027" />
            @if (form.controls.season.hasError('required')) {
              <mat-error>Вкажіть сезон</mat-error>
            }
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
            @if (form.controls.startDate.hasError('required')) {
              <mat-error>Оберіть дату початку</mat-error>
            }
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Дата завершення</mat-label>
            <input matInput type="date" formControlName="endDate" />
            @if (form.controls.endDate.hasError('required')) {
              <mat-error>Оберіть дату завершення</mat-error>
            }
          </mat-form-field>
        </div>

        <div class="form-row-2">
          <mat-form-field appearance="outline">
            <mat-label>Дедлайн заявок</mat-label>
            <input matInput type="date" formControlName="registrationDeadline" />
            @if (form.controls.registrationDeadline.hasError('required')) {
              <mat-error>Оберіть дедлайн заявок</mat-error>
            }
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

        @if (form.hasError('endBeforeStart')) {
          <div class="role-notice role-notice-warn" role="alert">
            <mat-icon aria-hidden="true">error_outline</mat-icon>
            <span>Дата завершення не може бути раніше дати початку.</span>
          </div>
        }
        @if (form.hasError('deadlineAfterStart')) {
          <div class="role-notice role-notice-warn" role="alert">
            <mat-icon aria-hidden="true">error_outline</mat-icon>
            <span>Дедлайн заявок не може бути пізніше дати початку турніру.</span>
          </div>
        }

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Місце проведення</mat-label>
          <input matInput formControlName="location" />
          @if (form.controls.location.hasError('required')) {
            <mat-error>Вкажіть місце проведення</mat-error>
          }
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

  protected readonly form = this.fb.group(
    {
      name: [this.data.competition?.name ?? '', [Validators.required, Validators.minLength(2)]],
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
    },
    { validators: [competitionDatesValidator] },
  );

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.dialogRef.close(this.form.getRawValue());
  }
}
