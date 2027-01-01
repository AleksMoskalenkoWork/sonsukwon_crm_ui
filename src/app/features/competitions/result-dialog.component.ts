import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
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

import {
  CompetitionDiscipline,
  CompetitionPlacement,
  CompetitionResult,
} from '../../core/models/crm.models';
import { CrmStoreService, ResultPayload } from '../../core/services/crm-store.service';
import {
  ALL_DISCIPLINES,
  calculateCompetitionPoints,
  formatPoints,
} from '../../core/utils/scoring.util';

export interface ResultDialogData {
  readonly competitionId: string;
  readonly result: CompetitionResult | null;
}

const placementCapacityValidator: ValidatorFn = (
  control: AbstractControl,
): ValidationErrors | null => {
  const placement = control.get('placement')?.value;
  const count = Math.round(Number(control.get('categoryAthletesCount')?.value));
  if (!Number.isFinite(count)) {
    return null;
  }
  if (placement === 2 && count < 2) {
    return { placementExceedsCount: 2 };
  }
  if (placement === 3 && count < 3) {
    return { placementExceedsCount: 3 };
  }
  return null;
};

@Component({
  selector: 'app-result-dialog',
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
    <h2 mat-dialog-title>
      {{ data.result ? 'Редагувати результат' : 'Додати результат турніру' }}
    </h2>
    <mat-dialog-content>
      <form [formGroup]="form" class="dialog-form" (ngSubmit)="save()">
        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Спортсмен</mat-label>
          <mat-select formControlName="athleteId">
            @for (athlete of store.athletes(); track athlete.id) {
              <mat-option [value]="athlete.id">{{ athlete.fullName }}</mat-option>
            }
          </mat-select>
          @if (form.controls.athleteId.hasError('required')) {
            <mat-error>Оберіть спортсмена</mat-error>
          }
        </mat-form-field>

        <div class="form-row-2">
          <mat-form-field appearance="outline">
            <mat-label>Дисципліна</mat-label>
            <mat-select formControlName="discipline">
              @for (item of disciplines; track item.value) {
                <mat-option [value]="item.value">{{ item.label }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Категорія</mat-label>
            <input matInput formControlName="categoryLabel" placeholder="Юніори -57 кг" />
            @if (form.controls.categoryLabel.hasError('required')) {
              <mat-error>Вкажіть категорію</mat-error>
            }
          </mat-form-field>
        </div>

        <div class="form-row-2">
          <mat-form-field appearance="outline">
            <mat-label>Зайняте місце</mat-label>
            <mat-select formControlName="placement">
              <mat-option [value]="1">1 місце</mat-option>
              <mat-option [value]="2">2 місце</mat-option>
              <mat-option [value]="3">3 місце</mat-option>
              <mat-option value="none">Без місця</mat-option>
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Спортсменів у категорії</mat-label>
            <input matInput type="number" min="1" formControlName="categoryAthletesCount" />
            <mat-hint>Якщо 1 місце та 1 спортсмен → 1,5 б.</mat-hint>
            @if (
              form.controls.categoryAthletesCount.hasError('required') ||
              form.controls.categoryAthletesCount.hasError('min')
            ) {
              <mat-error>Щонайменше 1 спортсмен</mat-error>
            }
          </mat-form-field>
        </div>

        @if (form.hasError('placementExceedsCount')) {
          <div class="role-notice role-notice-warn" role="alert">
            <mat-icon aria-hidden="true">error_outline</mat-icon>
            <span>
              Для {{ form.getError('placementExceedsCount') }}-го місця у категорії має бути
              щонайменше {{ form.getError('placementExceedsCount') }} спортсмени.
            </span>
          </div>
        }

        <div class="points-preview">
          <mat-icon aria-hidden="true">calculate</mat-icon>
          <span
            >Нараховується балів: <strong>{{ previewPoints() }} б.</strong></span
          >
        </div>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>Скасувати</button>
      <button mat-flat-button type="button" [disabled]="form.invalid" (click)="save()">
        Зберегти результат
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .points-preview {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 14px;
      border-radius: 10px;
      background: #e8eef8;
      color: var(--crm-navy);
      font-size: 0.9rem;
    }
  `,
})
export class ResultDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialogRef = inject(MatDialogRef<ResultDialogComponent, ResultPayload>);

  protected readonly data = inject<ResultDialogData>(MAT_DIALOG_DATA);
  protected readonly store = inject(CrmStoreService);
  protected readonly disciplines = ALL_DISCIPLINES;

  protected readonly form = this.fb.group(
    {
      athleteId: [
        this.data.result?.athleteId ?? this.store.athletes()[0]?.id ?? '',
        [Validators.required],
      ],
      discipline: this.fb.control<CompetitionDiscipline>(
        this.data.result?.discipline ?? 'sparring',
        [Validators.required],
      ),
      placement: this.fb.control<CompetitionPlacement>(this.data.result?.placement ?? 1, [
        Validators.required,
      ]),
      categoryAthletesCount: [
        this.data.result?.categoryAthletesCount ?? 2,
        [Validators.required, Validators.min(1)],
      ],
      categoryLabel: [this.data.result?.categoryLabel ?? '', [Validators.required]],
    },
    { validators: [placementCapacityValidator] },
  );

  private readonly formValue = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  protected readonly previewPoints = computed(() => {
    const val = this.formValue();
    const placement: CompetitionPlacement = val.placement ?? 1;
    const count = Math.max(1, Number(val.categoryAthletesCount ?? 1));
    return formatPoints(calculateCompetitionPoints(placement, count));
  });

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    this.dialogRef.close({
      competitionId: this.data.competitionId,
      athleteId: raw.athleteId,
      discipline: raw.discipline,
      placement: raw.placement,
      categoryAthletesCount: Math.max(1, Number(raw.categoryAthletesCount)),
      categoryLabel: raw.categoryLabel,
    });
  }
}
