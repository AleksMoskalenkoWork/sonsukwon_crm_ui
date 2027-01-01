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
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';

import { TrainingGroup } from '../../core/models/crm.models';
import { CrmStoreService, TrainingGroupPayload } from '../../core/services/crm-store.service';

export interface GroupDialogData {
  readonly group: TrainingGroup | null;
}

function minSelected(min: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value: unknown = control.value;
    return Array.isArray(value) && value.length >= min ? null : { minSelected: true };
  };
}

@Component({
  selector: 'app-group-dialog',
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
    <h2 mat-dialog-title>
      {{ data.group ? 'Редагування групи' : 'Нова навчальна група' }}
    </h2>
    <mat-dialog-content>
      <form [formGroup]="form" class="dialog-form" (ngSubmit)="save()">
        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Назва групи</mat-label>
          <input
            matInput
            formControlName="name"
            placeholder="Наприклад: Збірна клубу · Старші юніори"
          />
          @if (
            form.controls.name.hasError('required') || form.controls.name.hasError('minlength')
          ) {
            <mat-error>Вкажіть назву групи (мін. 2 символи)</mat-error>
          }
        </mat-form-field>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Закріплені тренери</mat-label>
          <mat-select formControlName="coachIds" multiple>
            @for (coach of store.coaches(); track coach.id) {
              <mat-option [value]="coach.id">
                {{ coach.fullName }}{{ coach.active ? '' : ' (неактивний)' }}
              </mat-option>
            }
          </mat-select>
          <mat-hint>Лише закріплені тренери зможуть відмічати присутність</mat-hint>
          @if (form.controls.coachIds.hasError('minSelected')) {
            <mat-error>Оберіть хоча б одного тренера</mat-error>
          }
        </mat-form-field>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Спортсмени групи</mat-label>
          <mat-select formControlName="athleteIds" multiple>
            @for (athlete of sortedAthletes(); track athlete.id) {
              <mat-option [value]="athlete.id">
                {{ athlete.fullName }} — {{ coachName(athlete.coachId)
                }}{{ athlete.active ? '' : ' (неактивний)' }}
              </mat-option>
            }
          </mat-select>
          <mat-hint>Обрано спортсменів: {{ selectedAthletesCount() }}</mat-hint>
        </mat-form-field>

        <div class="form-row-2">
          <mat-form-field appearance="outline">
            <mat-label>Розклад занять</mat-label>
            <input matInput formControlName="schedule" placeholder="Пн, Ср, Пт · 18:30–20:00" />
            @if (form.controls.schedule.hasError('required')) {
              <mat-error>Вкажіть розклад</mat-error>
            }
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Вартість 1 тренування (грн)</mat-label>
            <input matInput type="number" min="0" step="10" formControlName="sessionPrice" />
            <mat-hint>Для авторозрахунку «Сума»; 0 — вручну</mat-hint>
            @if (form.controls.sessionPrice.hasError('min')) {
              <mat-error>Вартість не може бути відʼємною</mat-error>
            }
          </mat-form-field>
        </div>

        <div class="form-row-2">
          <mat-form-field appearance="outline">
            <mat-label>Вікова категорія</mat-label>
            <input matInput formControlName="ageCategory" placeholder="Наприклад: 12–16 років" />
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Зал / локація</mat-label>
            <input
              matInput
              formControlName="gymLocation"
              placeholder="Зал «Центр» (вул. Шевченка, 24)"
            />
            @if (form.controls.gymLocation.hasError('required')) {
              <mat-error>Вкажіть локацію залу</mat-error>
            }
          </mat-form-field>
        </div>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Опис групи</mat-label>
          <textarea
            matInput
            rows="2"
            formControlName="description"
            placeholder="Спрямування, цілі підготовки"
          ></textarea>
        </mat-form-field>

        <mat-slide-toggle formControlName="active">
          Активна група (доступна для відмітки присутності)
        </mat-slide-toggle>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>Скасувати</button>
      <button mat-flat-button type="button" [disabled]="form.invalid" (click)="save()">
        {{ data.group ? 'Зберегти зміни' : 'Створити групу' }}
      </button>
    </mat-dialog-actions>
  `,
})
export class GroupDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialogRef = inject(MatDialogRef<GroupDialogComponent, TrainingGroupPayload>);

  protected readonly data = inject<GroupDialogData>(MAT_DIALOG_DATA);
  protected readonly store = inject(CrmStoreService);

  private readonly coachNameMap = computed(
    () => new Map(this.store.coaches().map((coach) => [coach.id, coach.fullName])),
  );

  protected readonly sortedAthletes = computed(() =>
    [...this.store.athletes()].sort((a, b) => a.fullName.localeCompare(b.fullName, 'uk')),
  );

  protected readonly form = this.fb.group({
    name: [this.data.group?.name ?? '', [Validators.required, Validators.minLength(2)]],
    coachIds: this.fb.control<string[]>([...(this.data.group?.coachIds ?? [])], [minSelected(1)]),
    athleteIds: this.fb.control<string[]>([...(this.data.group?.athleteIds ?? [])]),
    schedule: [this.data.group?.schedule ?? '', [Validators.required]],
    gymLocation: [this.data.group?.gymLocation ?? '', [Validators.required]],
    ageCategory: [this.data.group?.ageCategory ?? ''],
    description: [this.data.group?.description ?? ''],
    sessionPrice: [this.data.group?.sessionPrice ?? 200, [Validators.min(0)]],
    active: [this.data.group?.active ?? true],
  });

  private readonly selectedAthleteIds = toSignal(this.form.controls.athleteIds.valueChanges, {
    initialValue: this.form.controls.athleteIds.getRawValue(),
  });

  protected readonly selectedAthletesCount = computed(() => this.selectedAthleteIds().length);

  protected coachName(coachId: string): string {
    return this.coachNameMap().get(coachId) ?? 'Без тренера';
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    this.dialogRef.close({
      name: raw.name,
      coachIds: raw.coachIds,
      athleteIds: raw.athleteIds,
      schedule: raw.schedule,
      gymLocation: raw.gymLocation,
      ageCategory: raw.ageCategory,
      description: raw.description,
      sessionPrice: Math.max(0, Math.round(Number(raw.sessionPrice) || 0)),
      active: raw.active,
    });
  }
}
